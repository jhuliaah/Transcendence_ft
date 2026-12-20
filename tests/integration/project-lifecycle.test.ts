// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import {
  applyProjectResult,
  createProject,
  startProjectExecution,
  submitProject,
  updateProject
} from '../../src/lib/server/services/project';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

const prisma = getPrisma();

const testEmails = [
  'lifecycle-author@example.com',
  'lifecycle-owner@example.com',
  'lifecycle-member@example.com'
];
const testCommunityNames = ['Project Lifecycle Community'];

let communityId: string;
let authorId: string;
let ownerId: string;
let memberId: string;

async function createDraft(authorUserId = authorId) {
  const result = await createProject(
    { title: 'Lifecycle project', description: 'Project description' },
    communityId,
    authorUserId
  );

  if (!result.success) {
    throw new Error(`Could not create test project: ${result.reason}`);
  }

  return result.project;
}

function applyResult(projectId: string, outcome: 'APPROVED' | 'REJECTED' | 'EXPIRED') {
  return prisma.$transaction((tx) => applyProjectResult(tx, projectId, outcome));
}

async function setStatus(
  projectId: string,
  status: 'VOTING' | 'APPROVED' | 'REJECTED' | 'EXPIRED'
) {
  await prisma.project.update({ where: { id: projectId }, data: { status } });
}

async function eventsOf(projectId: string) {
  return prisma.communityEvent.findMany({
    where: { entityType: 'PROJECT', entityId: projectId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
  });
}

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const [author, owner, member] = await Promise.all([
    createTestUser(testEmails[0], 'Lifecycle Author'),
    createTestUser(testEmails[1], 'Lifecycle Owner'),
    createTestUser(testEmails[2], 'Lifecycle Member')
  ]);

  authorId = author.id;
  ownerId = owner.id;
  memberId = member.id;

  const community = await createTestCommunity({ name: testCommunityNames[0] });
  communityId = community.id;

  await Promise.all([
    createTestMembership({ userId: ownerId, communityId, role: 'OWNER', status: 'ACTIVE' }),
    createTestMembership({ userId: authorId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: memberId, communityId, role: 'MEMBER', status: 'ACTIVE' })
  ]);
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

describe('project lifecycle', () => {
  it('creates every project as DRAFT', async () => {
    const project = await createDraft();

    expect(project.status).toBe('DRAFT');
  });

  it('lets the author submit a draft, persisting VOTING and the event', async () => {
    const project = await createDraft();

    const result = await submitProject(project.id, authorId);

    expect(result).toEqual({
      success: true,
      project: { id: project.id, communityId, status: 'VOTING' }
    });
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      'VOTING'
    );

    const events = await eventsOf(project.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      communityId,
      actorId: authorId,
      type: 'PROJECT_SUBMITTED',
      payload: { from: 'DRAFT', to: 'VOTING' }
    });
  });

  it('does not let another member, not even an owner, submit the project', async () => {
    const project = await createDraft();

    for (const userId of [memberId, ownerId]) {
      expect(await submitProject(project.id, userId)).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
    }

    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      'DRAFT'
    );
    expect(await eventsOf(project.id)).toHaveLength(0);
  });

  it('refuses an author who left the community', async () => {
    const project = await createDraft();
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: authorId },
      data: { status: 'LEFT' }
    });

    expect(await submitProject(project.id, authorId)).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });
  });

  it('refuses a project of a deleted community', async () => {
    const project = await createDraft();
    await prisma.community.update({ where: { id: communityId }, data: { deletedAt: new Date() } });

    expect(await submitProject(project.id, authorId)).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
  });

  it('refuses a project that does not exist or belongs to another community', async () => {
    const project = await createDraft();

    expect(await submitProject('does-not-exist', authorId)).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
    expect(await submitProject(project.id, authorId, 'another-community')).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
  });

  it('refuses to submit a project that is not a draft', async () => {
    const project = await createDraft();
    await setStatus(project.id, 'VOTING');

    expect(await submitProject(project.id, authorId)).toEqual({
      success: false,
      reason: 'INVALID_STATE'
    });
  });

  it('freezes the project after the submission', async () => {
    const project = await createDraft();
    await submitProject(project.id, authorId);

    expect(
      await updateProject(project.id, authorId, { title: 'Changed', description: 'Changed' })
    ).toEqual({ success: false, reason: 'NOT_DRAFT' });

    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(stored.title).toBe('Lifecycle project');
  });

  it('records exactly one submission when the author submits concurrently', async () => {
    const project = await createDraft();

    const results = await Promise.all(
      Array.from({ length: 8 }, () => submitProject(project.id, authorId))
    );

    expect(results.filter((result) => result.success)).toHaveLength(1);
    for (const result of results.filter((item) => !item.success)) {
      expect(['INVALID_STATE', 'CONFLICT']).toContain(result.success ? '' : result.reason);
    }
    expect(await eventsOf(project.id)).toHaveLength(1);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      'VOTING'
    );
  });

  it('applies a voting outcome once, as a system event', async () => {
    const project = await createDraft();
    await submitProject(project.id, authorId);

    const results = await Promise.all([
      applyResult(project.id, 'APPROVED'),
      applyResult(project.id, 'REJECTED'),
      applyResult(project.id, 'APPROVED')
    ]);

    expect(results.filter((result) => result.success)).toHaveLength(1);

    const stored = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(['APPROVED', 'REJECTED']).toContain(stored.status);

    const decision = (await eventsOf(project.id)).filter((event) => event.actorId === null);
    expect(decision).toHaveLength(1);
    expect(decision[0].type).toBe(`PROJECT_${stored.status}`);
  });

  it('refuses a voting outcome for a draft', async () => {
    const project = await createDraft();

    expect(await applyResult(project.id, 'APPROVED')).toEqual({
      success: false,
      reason: 'INVALID_STATE'
    });
  });

  it('keeps an approved project APPROVED until its author starts the execution', async () => {
    const project = await createDraft();
    await submitProject(project.id, authorId);
    await applyResult(project.id, 'APPROVED');

    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      'APPROVED'
    );

    for (const userId of [ownerId, memberId]) {
      expect(await startProjectExecution(project.id, userId)).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
    }

    expect(await startProjectExecution(project.id, authorId)).toEqual({
      success: true,
      project: { id: project.id, communityId, status: 'EXECUTION' }
    });
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      'EXECUTION'
    );

    const types = (await eventsOf(project.id)).map((event) => event.type);
    expect(types).toEqual(['PROJECT_SUBMITTED', 'PROJECT_APPROVED', 'PROJECT_EXECUTION_STARTED']);
  });

  it('never starts the execution of a rejected, voting or draft project', async () => {
    const draft = await createDraft();
    const voting = await createDraft();
    const rejected = await createDraft();
    await setStatus(voting.id, 'VOTING');
    await setStatus(rejected.id, 'REJECTED');

    for (const project of [draft, voting, rejected]) {
      expect(await startProjectExecution(project.id, authorId)).toEqual({
        success: false,
        reason: 'INVALID_STATE'
      });
    }
  });

  it.each(['REJECTED', 'EXPIRED'] as const)(
    'does not submit a %s project again',
    async (status) => {
      const project = await createDraft();
      await setStatus(project.id, status);

      expect(await submitProject(project.id, authorId)).toEqual({
        success: false,
        reason: 'INVALID_STATE'
      });
    }
  );

  it('expires a voting that ended without quorum', async () => {
    const project = await createDraft();
    await submitProject(project.id, authorId);

    expect((await applyResult(project.id, 'EXPIRED')).success).toBe(true);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe(
      'EXPIRED'
    );
    expect((await eventsOf(project.id)).map((event) => event.type)).toEqual([
      'PROJECT_SUBMITTED',
      'PROJECT_EXPIRED'
    ]);
  });
});
