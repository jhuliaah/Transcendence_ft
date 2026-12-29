// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { createCommunity } from '../../src/lib/server/services/community';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
import { startProjectExecution } from '../../src/lib/server/services/project';
import {
  decideTaskParticipation,
  getProjectPage,
  leaveTask,
  requestTaskParticipation
} from '../../src/lib/server/services/task-participation';
import { cleanupTestData } from './helpers/cleanup';
import { createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const testEmails = [
  'tasks-author@example.com',
  'tasks-a@example.com',
  'tasks-b@example.com',
  'tasks-outsider@example.com'
];
const testCommunityNames = ['Task Participation Community'];

let communityId: string;
let authorId: string;
let aId: string;
let bId: string;
let outsiderId: string;
let projectId: string;
// One place only: the capacity is easy to fill.
let soloTaskId: string;
let pairTaskId: string;

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const users = await Promise.all(
    testEmails.map((email, index) => createTestUser(email, ['Autora', 'Ana', 'Bia', 'Fora'][index]))
  );
  [authorId, aId, bId, outsiderId] = users.map((user) => user.id);

  const created = await createCommunity(
    { name: testCommunityNames[0], visibility: 'PUBLIC', joinPolicy: 'OPEN' },
    authorId
  );
  if (!created.success) throw new Error('Could not create the community');
  communityId = created.community.id;

  await Promise.all([
    createTestMembership({ userId: aId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: bId, communityId, role: 'MEMBER', status: 'ACTIVE' })
  ]);

  // Straight to execution: the voting that leads here has its own tests.
  const project = await prisma.project.create({
    data: {
      communityId,
      authorId,
      title: 'Horta comunitária',
      description: 'Plantar na praça.',
      status: 'EXECUTION',
      communityShare: 20
    },
    select: { id: true }
  });
  projectId = project.id;

  const solo = await prisma.projectTask.create({
    data: { projectId, title: 'Regar', description: '', stack: '', capacity: 1, percent: 40 },
    select: { id: true }
  });
  const pair = await prisma.projectTask.create({
    data: { projectId, title: 'Plantar', description: '', stack: '', capacity: 2, percent: 40 },
    select: { id: true }
  });
  soloTaskId = solo.id;
  pairTaskId = pair.id;
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

describe('asking to participate', () => {
  it('waits for the author, and only an acceptance takes a place', async () => {
    expect(await requestTaskParticipation(soloTaskId, aId, communityId)).toEqual({
      success: true,
      status: 'PENDING'
    });
    // A pending request takes no place: someone else can still ask.
    expect(await requestTaskParticipation(soloTaskId, bId, communityId)).toMatchObject({
      success: true
    });

    expect(await decideTaskParticipation(soloTaskId, aId, authorId, true, communityId)).toEqual({
      success: true,
      status: 'ACCEPTED'
    });
    // Full now: Bia's request can no longer be accepted, and nobody new can ask.
    expect(await decideTaskParticipation(soloTaskId, bId, authorId, true, communityId)).toEqual({
      success: false,
      reason: 'TASK_FULL'
    });
    expect(await requestTaskParticipation(soloTaskId, authorId, communityId)).toEqual({
      success: false,
      reason: 'TASK_FULL'
    });
  });

  it('refuses a second request for the same task', async () => {
    await requestTaskParticipation(pairTaskId, aId, communityId);

    expect(await requestTaskParticipation(pairTaskId, aId, communityId)).toEqual({
      success: false,
      reason: 'ALREADY_PARTICIPATING'
    });
    expect(await prisma.taskParticipation.count({ where: { taskId: pairTaskId } })).toBe(1);
  });

  it('lets a member take part in several tasks of the same project', async () => {
    for (const taskId of [soloTaskId, pairTaskId]) {
      await requestTaskParticipation(taskId, aId, communityId);
      expect(await decideTaskParticipation(taskId, aId, authorId, true, communityId)).toMatchObject(
        { success: true }
      );
    }
  });

  it('is only for active members of the community', async () => {
    expect(await requestTaskParticipation(pairTaskId, outsiderId, communityId)).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });
  });

  it('is only for projects in execution', async () => {
    await prisma.project.update({ where: { id: projectId }, data: { status: 'APPROVED' } });

    expect(await requestTaskParticipation(pairTaskId, aId, communityId)).toEqual({
      success: false,
      reason: 'NOT_IN_EXECUTION'
    });
  });

  it('does not find a task through another community', async () => {
    expect(await requestTaskParticipation(pairTaskId, aId, 'other-community')).toEqual({
      success: false,
      reason: 'TASK_NOT_FOUND'
    });
  });
});

describe('answering a request', () => {
  it('is only for the project author', async () => {
    await requestTaskParticipation(pairTaskId, aId, communityId);

    expect(await decideTaskParticipation(pairTaskId, aId, bId, true, communityId)).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
  });

  it('refuses, and the person can ask again later', async () => {
    await requestTaskParticipation(pairTaskId, aId, communityId);

    expect(await decideTaskParticipation(pairTaskId, aId, authorId, false, communityId)).toEqual({
      success: true,
      status: 'REFUSED'
    });
    expect(await decideTaskParticipation(pairTaskId, aId, authorId, true, communityId)).toEqual({
      success: false,
      reason: 'NOT_PENDING'
    });
    expect(await requestTaskParticipation(pairTaskId, aId, communityId)).toMatchObject({
      success: true,
      status: 'PENDING'
    });
  });

  it('never passes the capacity when two acceptances happen at the same time', async () => {
    await requestTaskParticipation(soloTaskId, aId, communityId);
    await requestTaskParticipation(soloTaskId, bId, communityId);

    const results = await Promise.all([
      decideTaskParticipation(soloTaskId, aId, authorId, true, communityId),
      decideTaskParticipation(soloTaskId, bId, authorId, true, communityId)
    ]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(results.filter((result) => !result.success)).toEqual([
      { success: false, reason: 'TASK_FULL' }
    ]);
    expect(
      await prisma.taskParticipation.count({ where: { taskId: soloTaskId, status: 'ACCEPTED' } })
    ).toBe(1);
  });
});

describe('leaving a task', () => {
  it('needs nobody to approve and frees the place', async () => {
    await requestTaskParticipation(soloTaskId, aId, communityId);
    await decideTaskParticipation(soloTaskId, aId, authorId, true, communityId);

    expect(await leaveTask(soloTaskId, aId, communityId)).toEqual({
      success: true,
      status: 'LEFT'
    });
    expect(await requestTaskParticipation(soloTaskId, bId, communityId)).toMatchObject({
      success: true
    });
  });

  it('only takes the person out of their own participation', async () => {
    await requestTaskParticipation(soloTaskId, aId, communityId);
    await decideTaskParticipation(soloTaskId, aId, authorId, true, communityId);

    // Bia has nothing in this task, so her leaving changes nobody else.
    expect(await leaveTask(soloTaskId, bId, communityId)).toEqual({
      success: false,
      reason: 'NOT_PARTICIPATING'
    });
    expect(
      await prisma.taskParticipation.findUniqueOrThrow({
        where: { taskId_userId: { taskId: soloTaskId, userId: aId } }
      })
    ).toMatchObject({ status: 'ACCEPTED' });
  });
});

describe('the project page', () => {
  it('shows places, participants and, to the author only, the requests', async () => {
    await requestTaskParticipation(pairTaskId, aId, communityId);
    await decideTaskParticipation(pairTaskId, aId, authorId, true, communityId);
    await requestTaskParticipation(pairTaskId, bId, communityId);

    const forAuthor = await getProjectPage(projectId, communityId, authorId);
    const plant = forAuthor?.tasks.find((task) => task.id === pairTaskId);
    expect(plant).toMatchObject({
      capacity: 2,
      participants: [{ userId: aId, name: 'Ana' }],
      pending: [{ userId: bId, name: 'Bia' }]
    });

    const forBia = await getProjectPage(projectId, communityId, bId);
    expect(forBia?.tasks.find((task) => task.id === pairTaskId)).toMatchObject({
      pending: [],
      myStatus: 'PENDING'
    });
  });

  it('is not shown to who is not a member, nor for a draft', async () => {
    expect(await getProjectPage(projectId, communityId, outsiderId)).toBeNull();

    await prisma.project.update({ where: { id: projectId }, data: { status: 'DRAFT' } });
    expect(await getProjectPage(projectId, communityId, authorId)).toBeNull();
  });

  it('lets the author start the execution of an approved project', async () => {
    await prisma.project.update({ where: { id: projectId }, data: { status: 'APPROVED' } });

    expect(await startProjectExecution(projectId, aId, communityId)).toMatchObject({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(await startProjectExecution(projectId, authorId, communityId)).toMatchObject({
      success: true
    });
  });
});

describe('leaving the community', () => {
  it.each(['leaves', 'is removed'])('frees the place of who %s', async (how) => {
    await requestTaskParticipation(soloTaskId, aId, communityId);
    await decideTaskParticipation(soloTaskId, aId, authorId, true, communityId);
    await requestTaskParticipation(pairTaskId, aId, communityId);

    const gone =
      how === 'leaves'
        ? await leaveCommunity(communityId, aId)
        : await removeCommunityMember({ communityId, actorId: authorId, targetUserId: aId });
    expect(gone).toEqual({ success: true });

    const page = await getProjectPage(projectId, communityId, authorId);
    expect(page?.tasks.flatMap((task) => [...task.participants, ...task.pending])).toEqual([]);
    expect(await requestTaskParticipation(soloTaskId, bId, communityId)).toEqual({
      success: true,
      status: 'PENDING'
    });
  });
});
