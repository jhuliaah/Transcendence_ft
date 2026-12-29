// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { deleteCommunity } from '../../src/lib/server/services/community-deletion';
import {
  acceptCommunityInvitation,
  createCommunityInvitation,
  rejectCommunityInvitation,
  revokeCommunityInvitation
} from '../../src/lib/server/services/community-invitation';
import { lockCommunity } from '../../src/lib/server/services/community-lifecycle';
import {
  approveCommunityJoinRequest,
  cancelCommunityJoinRequest,
  rejectCommunityJoinRequest,
  requestCommunityJoin
} from '../../src/lib/server/services/community-join-request';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
import { updateCommunitySettings } from '../../src/lib/server/services/community-settings';

const prisma = getPrisma();

const emails = {
  owner: 'deletion-race-owner@example.com',
  admin: 'deletion-race-admin@example.com',
  member: 'deletion-race-member@example.com',
  target: 'deletion-race-target@example.com',
  requester: 'deletion-race-requester@example.com',
  invitee: 'deletion-race-invitee@example.com',
  newcomer: 'deletion-race-newcomer@example.com',
  outsiderLater: 'deletion-race-later@example.com'
};

const communityName = 'Community Deletion Concurrency Test';

async function cleanup() {
  // Found by name and by who belongs to it, so a community renamed by a failed run is also
  // cleaned up and cannot leak into the next one.
  await prisma.community.deleteMany({
    where: {
      OR: [
        { name: communityName },
        { memberships: { some: { user: { email: { in: Object.values(emails) } } } } }
      ]
    }
  });
  await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
}

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

type Users = Record<keyof typeof emails, { id: string }>;

async function seed() {
  const users = Object.fromEntries(
    await Promise.all(
      Object.entries(emails).map(async ([key, email]) => [
        key,
        await prisma.user.create({ data: { email, name: key } })
      ])
    )
  ) as Users;

  const community = await prisma.community.create({
    data: {
      name: communityName,
      joinPolicy: 'APPROVAL',
      memberships: {
        create: [
          { userId: users.owner.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.admin.id, role: 'ADMIN', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.member.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.target.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.requester.id, role: 'MEMBER', status: 'PENDING' }
        ]
      }
    }
  });

  const invitation = await prisma.communityInvitation.create({
    data: {
      communityId: community.id,
      invitedById: users.owner.id,
      invitedUserId: users.invitee.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }
  });

  const pendingRequest = await prisma.communityMembership.findUniqueOrThrow({
    where: { userId_communityId: { userId: users.requester.id, communityId: community.id } }
  });

  return { users, communityId: community.id, invitationId: invitation.id, pendingRequest };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Simulates "the removal is in progress": a transaction holds the exclusive lock on the
// community, the dependent operation is started while it is held, and only then the removal
// commits. The operation has to wait for the lock and, once it gets it, see the removed
// community. Nothing here depends on timing luck for the final answer; the short sleep only
// makes sure the operation really reached the lock before the removal commits.
async function whileRemovalIsInProgress<T>(
  communityId: string,
  operation: () => Promise<T>
): Promise<T> {
  let openGate!: () => void;
  let markLocked!: () => void;
  const gate = new Promise<void>((resolve) => (openGate = resolve));
  const locked = new Promise<void>((resolve) => (markLocked = resolve));

  const removal = prisma.$transaction(
    async (tx) => {
      await lockCommunity(tx, communityId, 'UPDATE');
      markLocked();
      await gate;
      await tx.community.update({ where: { id: communityId }, data: { deletedAt: new Date() } });
    },
    { timeout: 20_000 }
  );

  await locked;

  let settled = false;
  const pending = operation().finally(() => {
    settled = true;
  });

  await sleep(400);

  // It is still waiting: it did not slip through while the removal was in progress.
  expect(settled).toBe(false);

  openGate();
  await removal;

  return pending;
}

async function notificationsCount(communityId: string, type: string) {
  return prisma.notification.count({ where: { resourceId: communityId, type } });
}

describe('an operation that starts while the removal is in progress', () => {
  it('cannot create an invitation', async () => {
    const { users, communityId } = await seed();
    const before = await prisma.communityInvitation.count({ where: { communityId } });

    const result = await whileRemovalIsInProgress(communityId, () =>
      createCommunityInvitation(communityId, users.newcomer.id, users.owner.id)
    );

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    expect(await prisma.communityInvitation.count({ where: { communityId } })).toBe(before);
  });

  it('cannot accept an invitation', async () => {
    const { users, communityId, invitationId } = await seed();

    const result = await whileRemovalIsInProgress(communityId, () =>
      acceptCommunityInvitation(invitationId, users.invitee.id)
    );

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(
      await prisma.communityMembership.count({ where: { communityId, userId: users.invitee.id } })
    ).toBe(0);
    expect(
      (await prisma.communityInvitation.findUniqueOrThrow({ where: { id: invitationId } })).status
    ).toBe('PENDING');
    expect(await notificationsCount(invitationId, 'COMMUNITY_INVITATION_ACCEPTED')).toBe(0);
  });

  it('cannot reject or revoke an invitation', async () => {
    const { users, communityId, invitationId } = await seed();

    const [rejected, revoked] = await whileRemovalIsInProgress(communityId, () =>
      Promise.all([
        rejectCommunityInvitation(invitationId, users.invitee.id),
        revokeCommunityInvitation(invitationId, users.owner.id)
      ])
    );

    expect(rejected).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(revoked).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(
      (await prisma.communityInvitation.findUniqueOrThrow({ where: { id: invitationId } })).status
    ).toBe('PENDING');
  });

  it('cannot request to join, not even an open community', async () => {
    const { users, communityId } = await seed();

    await prisma.community.update({ where: { id: communityId }, data: { joinPolicy: 'OPEN' } });

    const result = await whileRemovalIsInProgress(communityId, () =>
      requestCommunityJoin(communityId, users.newcomer.id)
    );

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    expect(
      await prisma.communityMembership.count({ where: { communityId, userId: users.newcomer.id } })
    ).toBe(0);
  });

  it('cannot approve, reject or cancel a join request', async () => {
    const { users, communityId, pendingRequest } = await seed();

    const [approved, rejected, cancelled] = await whileRemovalIsInProgress(communityId, () =>
      Promise.all([
        approveCommunityJoinRequest(communityId, pendingRequest.id, users.owner.id),
        rejectCommunityJoinRequest(communityId, pendingRequest.id, users.admin.id),
        cancelCommunityJoinRequest(communityId, users.requester.id)
      ])
    );

    for (const result of [approved, rejected, cancelled]) {
      expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    }

    const after = await prisma.communityMembership.findUniqueOrThrow({
      where: { id: pendingRequest.id }
    });

    expect(after.status).toBe('PENDING');
    expect(after.joinedAt).toBeNull();
    expect(await notificationsCount(communityId, 'COMMUNITY_JOIN_REQUEST_APPROVED')).toBe(0);
  });

  it('cannot remove a member', async () => {
    const { users, communityId } = await seed();

    const result = await whileRemovalIsInProgress(communityId, () =>
      removeCommunityMember({
        communityId,
        actorId: users.admin.id,
        targetUserId: users.target.id
      })
    );

    expect(result).toEqual({ success: false, reason: 'NOT_MEMBER' });

    const target = await prisma.communityMembership.findUniqueOrThrow({
      where: { userId_communityId: { userId: users.target.id, communityId } }
    });

    expect(target.status).toBe('ACTIVE');
    expect(await notificationsCount(communityId, 'COMMUNITY_MEMBER_REMOVED')).toBe(0);
  });

  it('cannot leave the community', async () => {
    const { users, communityId } = await seed();

    const result = await whileRemovalIsInProgress(communityId, () =>
      leaveCommunity(communityId, users.member.id)
    );

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });

    const member = await prisma.communityMembership.findUniqueOrThrow({
      where: { userId_communityId: { userId: users.member.id, communityId } }
    });

    expect(member.status).toBe('ACTIVE');
    expect(await notificationsCount(communityId, 'COMMUNITY_MEMBER_LEFT')).toBe(0);
  });

  it('cannot change the settings', async () => {
    const { users, communityId } = await seed();

    const result = await whileRemovalIsInProgress(communityId, () =>
      updateCommunitySettings(communityId, users.owner.id, {
        name: 'Renamed while being removed',
        description: '',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN'
      })
    );

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });

    const community = await prisma.community.findUniqueOrThrow({ where: { id: communityId } });

    expect(community.name).toBe(communityName);
    expect(await notificationsCount(communityId, 'COMMUNITY_SETTINGS_UPDATED')).toBe(0);
  });

  it('cannot delete the community a second time', async () => {
    const { users, communityId } = await seed();

    const result = await whileRemovalIsInProgress(communityId, () =>
      deleteCommunity({ communityId, actorId: users.owner.id })
    );

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_ALREADY_DELETED' });
    // The removal in this scenario was a bare transaction: the second request must not have
    // added notifications of its own.
    expect(await notificationsCount(communityId, 'COMMUNITY_DELETED')).toBe(0);
  });
});

describe('the removal starts while an operation is in progress', () => {
  it('waits for the operation, which keeps its result, and then removes the community', async () => {
    const { users, communityId } = await seed();

    let openGate!: () => void;
    let markInside!: () => void;
    const gate = new Promise<void>((resolve) => (openGate = resolve));
    const inside = new Promise<void>((resolve) => (markInside = resolve));

    // A dependent write that already holds the shared lock and has not committed yet.
    const operation = prisma.$transaction(
      async (tx) => {
        const community = await lockCommunity(tx, communityId, 'SHARE');

        expect(community.state).toBe('ACTIVE');
        await tx.communityInvitation.create({
          data: {
            communityId,
            invitedById: users.owner.id,
            invitedUserId: users.newcomer.id,
            expiresAt: new Date(Date.now() + 60_000)
          }
        });
        markInside();
        await gate;
      },
      { timeout: 20_000 }
    );

    await inside;

    let settled = false;
    const removal = deleteCommunity({ communityId, actorId: users.owner.id }).finally(() => {
      settled = true;
    });

    await sleep(400);
    expect(settled).toBe(false);

    openGate();
    await operation;

    expect(await removal).toEqual({ success: true });

    // The operation that was already running was not torn apart: its invitation is preserved
    // as history, and the community ended up removed exactly once.
    expect(
      await prisma.communityInvitation.count({
        where: { communityId, invitedUserId: users.newcomer.id }
      })
    ).toBe(1);
    expect(
      (await prisma.community.findUniqueOrThrow({ where: { id: communityId } })).deletedAt
    ).not.toBeNull();
  });
});

describe('simultaneous requests', () => {
  it('lets exactly one of two removals win and notifies each member once', async () => {
    for (let round = 0; round < 3; round++) {
      await cleanup();

      const { users, communityId } = await seed();

      const results = await Promise.all([
        deleteCommunity({ communityId, actorId: users.owner.id }),
        deleteCommunity({ communityId, actorId: users.owner.id }),
        deleteCommunity({ communityId, actorId: users.owner.id })
      ]);

      expect(results.filter((result) => result.success)).toHaveLength(1);

      for (const result of results.filter((result) => !result.success)) {
        expect(result).toEqual({ success: false, reason: 'COMMUNITY_ALREADY_DELETED' });
      }

      const deletedAt = (await prisma.community.findUniqueOrThrow({ where: { id: communityId } }))
        .deletedAt;

      expect(deletedAt).not.toBeNull();

      const notifications = await prisma.notification.findMany({
        where: { type: 'COMMUNITY_DELETED', resourceId: communityId }
      });

      // Admin, member and target are the active members other than the owner.
      expect(notifications.map((notification) => notification.userId).sort()).toEqual(
        [users.admin.id, users.member.id, users.target.id].sort()
      );
    }
  });

  it('never leaves a half-done state when a removal races with every other operation', async () => {
    for (let round = 0; round < 3; round++) {
      await cleanup();

      const { users, communityId, invitationId, pendingRequest } = await seed();

      const [removal, invite, accept, approve, removeMember, settings, join] = await Promise.all([
        deleteCommunity({ communityId, actorId: users.owner.id }),
        createCommunityInvitation(communityId, users.newcomer.id, users.owner.id),
        acceptCommunityInvitation(invitationId, users.invitee.id),
        approveCommunityJoinRequest(communityId, pendingRequest.id, users.owner.id),
        removeCommunityMember({
          communityId,
          actorId: users.admin.id,
          targetUserId: users.target.id
        }),
        updateCommunitySettings(communityId, users.owner.id, {
          name: communityName,
          description: 'Changed during the race',
          visibility: 'PUBLIC',
          joinPolicy: 'APPROVAL'
        }),
        requestCommunityJoin(communityId, users.newcomer.id)
      ]);

      // The removal always wins eventually: nothing else can block it, and it runs once.
      expect(removal).toEqual({ success: true });

      const community = await prisma.community.findUniqueOrThrow({ where: { id: communityId } });

      expect(community.deletedAt).not.toBeNull();

      // Every operation either finished completely before the removal, with its effect saved,
      // or was refused completely, with no effect at all.
      const accepted = await prisma.communityInvitation.findUniqueOrThrow({
        where: { id: invitationId }
      });
      const inviteeMembership = await prisma.communityMembership.findUnique({
        where: { userId_communityId: { userId: users.invitee.id, communityId } }
      });

      if (accept.success) {
        expect(accepted.status).toBe('ACCEPTED');
        expect(inviteeMembership?.status).toBe('ACTIVE');
      } else {
        expect(accepted.status).toBe('PENDING');
        expect(inviteeMembership).toBeNull();
      }

      const approved = await prisma.communityMembership.findUniqueOrThrow({
        where: { id: pendingRequest.id }
      });

      expect(approved.status).toBe(approve.success ? 'ACTIVE' : 'PENDING');

      const target = await prisma.communityMembership.findUniqueOrThrow({
        where: { userId_communityId: { userId: users.target.id, communityId } }
      });

      expect(target.status).toBe(removeMember.success ? 'REMOVED' : 'ACTIVE');

      expect(community.description).toBe(settings.success ? 'Changed during the race' : null);

      const invitations = await prisma.communityInvitation.count({
        where: { communityId, invitedUserId: users.newcomer.id }
      });

      expect(invitations).toBe(invite.success ? 1 : 0);

      const newcomer = await prisma.communityMembership.findUnique({
        where: { userId_communityId: { userId: users.newcomer.id, communityId } }
      });

      expect(newcomer !== null).toBe(join.success);

      // Whatever happened before it, the removal notified the members that were still active
      // exactly once, and nobody was notified about an operation that did not happen.
      const removedNotifications = await prisma.notification.findMany({
        where: { type: 'COMMUNITY_DELETED', resourceId: communityId }
      });

      expect(new Set(removedNotifications.map((notification) => notification.userId)).size).toBe(
        removedNotifications.length
      );
      expect(removedNotifications.map((notification) => notification.userId)).not.toContain(
        users.owner.id
      );

      expect(await notificationsCount(invitationId, 'COMMUNITY_INVITATION_ACCEPTED')).toBe(
        accept.success ? 1 : 0
      );

      // The owner is the only manager besides the admin who removed the member.
      expect(await notificationsCount(communityId, 'COMMUNITY_MEMBER_REMOVED')).toBe(
        removeMember.success ? 1 : 0
      );

      // And from now on nothing depends on the community any more.
      expect(await requestCommunityJoin(communityId, users.outsiderLater.id)).toEqual({
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      });
    }
  });
});
