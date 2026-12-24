// @vitest-environment node

// Each test forces one order of operations with a lock held by the test itself, so the
// result does not depend on timing luck (issue #68).
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { saveEvent } from '../../src/lib/server/chat/store';
import { getPrisma } from '../../src/lib/server/db';
import type { Prisma } from '../../src/lib/server/generated/prisma/client';
import { registerUser } from '../../src/lib/server/services/auth';
import { markChatRead } from '../../src/lib/server/services/chat-overview';
import {
  createCommunityInvitation,
  revokeCommunityInvitation
} from '../../src/lib/server/services/community-invitation';
import { approveCommunityJoinRequest } from '../../src/lib/server/services/community-join-request';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
import { updateCommunitySettings } from '../../src/lib/server/services/community-settings';
import {
  createProject,
  startProjectExecution,
  submitProject,
  updateProject
} from '../../src/lib/server/services/project';
import { addProjectTask } from '../../src/lib/server/services/project-task';
import { castVote } from '../../src/lib/server/services/voting';
import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const emails = ['owner', 'admin', 'member', 'other', 'applicant', 'guest'].map(
  (name) => `race-${name}@example.com`
);
const registeredEmail = 'race-new@example.com';
const communityName = 'Race Community';

let ownerId: string;
let adminId: string;
let memberId: string;
let otherId: string;
let applicantId: string;
let guestId: string;
let communityId: string;

async function cleanup() {
  await cleanupTestData({
    userEmails: [...emails, registeredEmail],
    communityNames: [communityName]
  });
}

beforeEach(async () => {
  await cleanup();

  const users = await Promise.all(emails.map((email) => createTestUser(email)));
  [ownerId, adminId, memberId, otherId, applicantId, guestId] = users.map((user) => user.id);

  communityId = (await createTestCommunity({ name: communityName, joinPolicy: 'APPROVAL' })).id;

  await Promise.all([
    createTestMembership({ userId: ownerId, communityId, role: 'OWNER', status: 'ACTIVE' }),
    createTestMembership({ userId: adminId, communityId, role: 'ADMIN', status: 'ACTIVE' }),
    createTestMembership({ userId: memberId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: otherId, communityId, role: 'MEMBER', status: 'ACTIVE' })
  ]);
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

// Takes a lock in its own transaction and keeps it until `release` is called.
async function holdLock(
  sql: string,
  beforeCommit?: (tx: Prisma.TransactionClient) => Promise<unknown>
) {
  let release!: () => void;
  let held!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  const taken = new Promise<void>((resolve) => (held = resolve));

  const done = prisma.$transaction(
    async (tx) => {
      await tx.$queryRawUnsafe(sql).catch(() => tx.$executeRawUnsafe(sql));
      held();
      await released;
      await beforeCommit?.(tx);
    },
    { timeout: 20_000, maxWait: 10_000 }
  );

  await taken;

  return async () => {
    release();
    await done;
  };
}

const lockTable = (table: string) => `LOCK TABLE "${table}" IN EXCLUSIVE MODE`;

async function waitForBlockedQuery() {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const [{ waiting }] = await prisma.$queryRaw<[{ waiting: number }]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
    `;

    if (waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  throw new Error('No query ever waited for the lock');
}

async function settlesWithin(promise: Promise<unknown>, ms: number) {
  return Promise.race([
    promise.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))
  ]);
}

// The action has checked who is acting and is stopped on its write. A removal of that person
// must not complete before the write does: otherwise someone already removed still writes.
async function removalWaitsFor(
  lock: string,
  action: () => Promise<{ success?: boolean; ok?: boolean }>,
  actorId: string
) {
  const release = await holdLock(lock);
  const acting = action();
  await waitForBlockedQuery();

  const removal = removeCommunityMember({ communityId, actorId: ownerId, targetUserId: actorId });
  const removedEarly = await settlesWithin(removal, 700);

  await release();
  const [acted, removed] = await Promise.all([acting, removal]);

  expect(removedEarly).toBe(false);
  expect(acted.success ?? acted.ok).toBe(true);
  expect(removed.success).toBe(true);
}

async function createDraft() {
  const created = await createProject(
    { title: 'Race project', description: 'Description' },
    communityId,
    memberId
  );
  if (!created.success) throw new Error(created.reason);

  await prisma.projectTask.create({
    data: {
      projectId: created.project.id,
      title: 'All',
      description: 'All the work',
      stack: 'Node',
      capacity: 2,
      percent: 100
    }
  });

  return created.project.id;
}

async function openVoting() {
  const projectId = await createDraft();
  const submitted = await submitProject(projectId, memberId);
  if (!submitted.success) throw new Error(submitted.reason);

  return (await prisma.proposal.findUniqueOrThrow({ where: { projectId } })).id;
}

async function pendingRequest() {
  await createTestMembership({ userId: applicantId, communityId, status: 'PENDING' });

  return prisma.communityMembership.findUniqueOrThrow({
    where: { userId_communityId: { userId: applicantId, communityId } }
  });
}

describe('who acts is removed at the same time', () => {
  it('refuses a removal made by someone who lost the role before it was written', async () => {
    const release = await holdLock(
      `SELECT id FROM "Community" WHERE id = '${communityId}' FOR UPDATE`,
      (tx) =>
        tx.communityMembership.update({
          where: { userId_communityId: { userId: adminId, communityId } },
          data: { status: 'REMOVED' }
        })
    );
    const removal = removeCommunityMember({
      communityId,
      actorId: adminId,
      targetUserId: memberId
    });
    await waitForBlockedQuery();
    await release();

    expect((await removal).success).toBe(false);
    const target = await prisma.communityMembership.findUniqueOrThrow({
      where: { userId_communityId: { userId: memberId, communityId } }
    });
    expect(target.status).toBe('ACTIVE');
  });

  it('a vote being written', async () => {
    const proposalId = await openVoting();

    await removalWaitsFor(
      lockTable('Event'),
      () => castVote(proposalId, otherId, { choice: 'yes' }, communityId),
      otherId
    );
  });

  it('a chat message being saved', async () => {
    const draft = { kind: 1, tags: [['h', communityId]], content: 'oi' };

    await removalWaitsFor(
      lockTable('Event'),
      () => saveEvent(draft, otherId, communityId),
      otherId
    );
  });

  it('a task being added', async () => {
    const projectId = await createDraft();
    const task = { title: 'T', description: 'D', stack: 'S', capacity: '1', percent: '10' };

    await removalWaitsFor(
      lockTable('ProjectTask'),
      () => addProjectTask(projectId, memberId, task, communityId),
      memberId
    );
  });

  it('a draft being created', async () => {
    const input = { title: 'Draft', description: 'Description' };

    await removalWaitsFor(
      lockTable('Project'),
      () => createProject(input, communityId, memberId),
      memberId
    );
  });

  it('a draft being edited', async () => {
    const projectId = await createDraft();

    await removalWaitsFor(
      `SELECT id FROM "Project" WHERE id = '${projectId}' FOR UPDATE`,
      () => updateProject(projectId, memberId, { title: 'New', description: 'Text' }),
      memberId
    );
  });

  it('a project being submitted', async () => {
    const projectId = await createDraft();

    await removalWaitsFor(
      lockTable('CommunityEvent'),
      () => submitProject(projectId, memberId),
      memberId
    );
  });

  it('an invitation being created', async () => {
    await removalWaitsFor(
      lockTable('CommunityInvitation'),
      () => createCommunityInvitation(communityId, guestId, adminId),
      adminId
    );
  });

  it('an invitation being revoked', async () => {
    const created = await createCommunityInvitation(communityId, guestId, adminId);
    if (!created.success) throw new Error(created.reason);
    const { id } = created.invitation;

    await removalWaitsFor(
      `SELECT id FROM "CommunityInvitation" WHERE id = '${id}' FOR UPDATE`,
      () => revokeCommunityInvitation(id, adminId),
      adminId
    );
  });

  it('a join request being approved', async () => {
    const request = await pendingRequest();

    await removalWaitsFor(
      `SELECT id FROM "CommunityMembership" WHERE id = '${request.id}' FOR UPDATE`,
      () => approveCommunityJoinRequest(communityId, request.id, adminId),
      adminId
    );
  });
});

describe('marking as read while someone writes', () => {
  const lastRead = async (userId: string) => {
    const membership = await prisma.communityMembership.findFirstOrThrow({
      where: { communityId, userId },
      select: { lastReadSeq: true }
    });

    return membership.lastReadSeq;
  };

  it('does not wait for a membership held by a write, and marks the others', async () => {
    const release = await holdLock(
      `SELECT id FROM "CommunityMembership"
       WHERE "communityId" = '${communityId}' AND "userId" = '${memberId}' FOR SHARE`
    );
    const marking = markChatRead([memberId, otherId], communityId, 5);
    const finished = await settlesWithin(marking, 2000);

    await release();
    await marking;

    expect(finished).toBe(true);
    expect(await lastRead(otherId)).toBe(5);
    expect(await lastRead(memberId)).toBe(0);

    await markChatRead([memberId], communityId, 6);
    expect(await lastRead(memberId)).toBe(6);
  });
});

describe('the same thing asked twice at once', () => {
  it('creates one account for one e-mail', async () => {
    const input = { email: registeredEmail, password: 'password123' };
    const results = await Promise.all([registerUser(input), registerUser(input)]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(await prisma.user.count({ where: { email: registeredEmail } })).toBe(1);
  });

  it('keeps one of the two settings, never a mix of them', async () => {
    const settings = (name: string, joinPolicy: 'OPEN' | 'APPROVAL') => ({
      name,
      description: name,
      visibility: 'PUBLIC',
      joinPolicy
    });
    const first = settings(communityName, 'OPEN');
    const second = { ...settings(communityName, 'APPROVAL'), description: 'second' };

    const results = await Promise.all([
      updateCommunitySettings(communityId, ownerId, first),
      updateCommunitySettings(communityId, ownerId, second)
    ]);

    expect(results.map((result) => result.success)).toEqual([true, true]);
    const saved = await prisma.community.findUniqueOrThrow({ where: { id: communityId } });
    expect([
      [first.description, 'OPEN'],
      ['second', 'APPROVAL']
    ]).toContainEqual([saved.description, saved.joinPolicy]);
  });

  it('removes a member once and notifies once', async () => {
    const remove = () =>
      removeCommunityMember({ communityId, actorId: ownerId, targetUserId: memberId });
    const results = await Promise.all([remove(), remove()]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(
      await prisma.notification.count({
        where: { userId: memberId, type: 'COMMUNITY_MEMBER_REMOVED_SELF' }
      })
    ).toBe(1);
  });

  it('ends a membership once when leaving and being removed cross', async () => {
    const [left, removed] = await Promise.all([
      leaveCommunity(communityId, memberId),
      removeCommunityMember({ communityId, actorId: ownerId, targetUserId: memberId })
    ]);

    expect([left.success, removed.success].filter(Boolean)).toHaveLength(1);
    const membership = await prisma.communityMembership.findUniqueOrThrow({
      where: { userId_communityId: { userId: memberId, communityId } }
    });
    expect(membership.status).toBe(left.success ? 'LEFT' : 'REMOVED');
  });

  it('starts the execution of a project once', async () => {
    const projectId = await createDraft();
    await prisma.project.update({ where: { id: projectId }, data: { status: 'APPROVED' } });

    const results = await Promise.all([
      startProjectExecution(projectId, memberId),
      startProjectExecution(projectId, memberId)
    ]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(
      await prisma.communityEvent.count({
        where: { entityId: projectId, type: 'PROJECT_EXECUTION_STARTED' }
      })
    ).toBe(1);
  });
});
