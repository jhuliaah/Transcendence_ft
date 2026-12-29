// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { createCommunity } from '../../src/lib/server/services/community';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
import {
  createProject,
  startProjectExecution,
  submitProject,
  updateProject
} from '../../src/lib/server/services/project';
import {
  addProjectTask,
  removeProjectTask,
  setProjectCommunityShare,
  updateProjectTask
} from '../../src/lib/server/services/project-task';
import {
  decideTaskParticipation,
  leaveTask,
  requestTaskParticipation
} from '../../src/lib/server/services/task-participation';
import { castVote } from '../../src/lib/server/services/voting';
import { cleanupTestData } from './helpers/cleanup';
import { createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const testEmails = [
  'activity-author@example.com',
  'activity-a@example.com',
  'activity-b@example.com'
];
const testCommunityNames = ['Activity Notification Community'];

const TASK = { title: 'Tarefa', description: 'Trabalho', stack: 'Node', capacity: '2' };

let communityId: string;
let authorId: string;
let aId: string;
let bId: string;

// The types each person received, in no particular order, then forgotten for the next step.
async function received() {
  const rows = await prisma.notification.findMany({
    where: { userId: { in: [authorId, aId, bId] } },
    select: { userId: true, type: true }
  });
  await prisma.notification.deleteMany({ where: { userId: { in: [authorId, aId, bId] } } });

  const of = (userId: string) =>
    rows
      .filter((row) => row.userId === userId)
      .map((row) => row.type)
      .sort();

  return { author: of(authorId), a: of(aId), b: of(bId) };
}

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const users = await Promise.all(testEmails.map((email) => createTestUser(email, 'Pessoa')));
  [authorId, aId, bId] = users.map((user) => user.id);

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
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

async function createDraft() {
  const created = await createProject(
    { title: 'Projeto', description: 'Descrição' },
    communityId,
    authorId
  );
  if (!created.success) throw new Error(created.reason);
  return created.project.id;
}

describe('activity notifications', () => {
  it('tells only the author about changes to a draft', async () => {
    const projectId = await createDraft();
    expect(await received()).toEqual({ author: ['PROJECT_CREATED'], a: [], b: [] });

    await updateProject(projectId, authorId, { title: 'Novo', description: 'Descrição' });
    const added = await addProjectTask(projectId, authorId, { ...TASK, percent: '100' });
    if (!added.success) throw new Error(added.reason);
    await updateProjectTask(projectId, added.task.id, authorId, { ...TASK, percent: '90' });
    await setProjectCommunityShare(projectId, authorId, { communityShare: '10' });
    await removeProjectTask(projectId, added.task.id, authorId);

    expect(await received()).toEqual({
      author: [
        'PROJECT_SHARE_UPDATED',
        'PROJECT_UPDATED',
        'TASK_CREATED',
        'TASK_DELETED',
        'TASK_UPDATED'
      ],
      a: [],
      b: []
    });
  });

  it('follows a project through voting, execution and participation', async () => {
    const projectId = await createDraft();
    const added = await addProjectTask(projectId, authorId, { ...TASK, percent: '100' });
    if (!added.success) throw new Error(added.reason);
    await received();

    await submitProject(projectId, authorId);
    expect(await received()).toEqual({ author: [], a: ['VOTING_OPENED'], b: ['VOTING_OPENED'] });

    const { id: proposalId } = await prisma.proposal.findUniqueOrThrow({ where: { projectId } });

    await castVote(proposalId, aId, { choice: 'yes' });
    expect(await received()).toEqual({ author: ['VOTE_CAST'], a: [], b: [] });

    // The second Yes of three closes the voting.
    await castVote(proposalId, bId, { choice: 'yes' });
    expect(await received()).toEqual({
      author: ['VOTE_CAST', 'VOTING_CLOSED'],
      a: ['VOTING_CLOSED'],
      b: ['VOTING_CLOSED']
    });

    await startProjectExecution(projectId, authorId);
    expect(await received()).toEqual({
      author: [],
      a: ['PROJECT_EXECUTION_STARTED'],
      b: ['PROJECT_EXECUTION_STARTED']
    });

    await requestTaskParticipation(added.task.id, aId);
    expect((await received()).author).toEqual(['TASK_PARTICIPATION_REQUESTED']);

    await decideTaskParticipation(added.task.id, aId, authorId, true);
    expect((await received()).a).toEqual(['TASK_PARTICIPATION_ACCEPTED']);

    await leaveTask(added.task.id, aId);
    expect((await received()).author).toEqual(['TASK_PARTICIPATION_LEFT']);
  });

  it('writes nothing when the action is refused', async () => {
    const projectId = await createDraft();
    await received();

    // No tasks yet, so the submission is refused.
    await submitProject(projectId, authorId);
    await updateProject(projectId, aId, { title: 'Outro', description: 'Descrição' });

    expect(await received()).toEqual({ author: [], a: [], b: [] });
  });

  // One task, with the project already running: the voting that leads here is tested above.
  async function taskInExecution() {
    const projectId = await createDraft();
    const added = await addProjectTask(projectId, authorId, { ...TASK, percent: '100' });
    if (!added.success) throw new Error(added.reason);
    await prisma.project.update({ where: { id: projectId }, data: { status: 'EXECUTION' } });
    await received();
    return added.task.id;
  }

  it('stops telling an author who was removed from the community', async () => {
    const created = await createProject({ title: 'Da Ana', description: 'D' }, communityId, aId);
    if (!created.success) throw new Error(created.reason);
    const projectId = created.project.id;
    await addProjectTask(projectId, aId, { ...TASK, percent: '100' });
    await submitProject(projectId, aId);
    const { id: proposalId } = await prisma.proposal.findUniqueOrThrow({ where: { projectId } });
    await removeCommunityMember({ communityId, actorId: authorId, targetUserId: aId });
    await received();

    expect((await castVote(proposalId, bId, { choice: 'yes' })).success).toBe(true);
    expect((await received()).a).toEqual([]);
  });

  it('does not tell the author about their own participation', async () => {
    const taskId = await taskInExecution();

    await requestTaskParticipation(taskId, authorId);
    await decideTaskParticipation(taskId, authorId, authorId, true);

    expect(await received()).toEqual({ author: [], a: [], b: [] });
  });

  it.each(['leaves', 'is removed'])('tells the author when who %s frees a place', async (how) => {
    const taskId = await taskInExecution();
    await requestTaskParticipation(taskId, aId);
    await decideTaskParticipation(taskId, aId, authorId, true);
    await received();

    if (how === 'leaves') await leaveCommunity(communityId, aId);
    else await removeCommunityMember({ communityId, actorId: authorId, targetUserId: aId });

    const { author } = await received();
    expect(author.filter((type) => type === 'TASK_PARTICIPATION_LEFT')).toHaveLength(1);
  });
});
