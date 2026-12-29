// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { authorizeCommunityAction } from '../../src/lib/server/services/community-access';
import { deleteCommunity } from '../../src/lib/server/services/community-deletion';
import {
  acceptCommunityInvitation,
  createCommunityInvitation,
  getCommunityInvitation,
  rejectCommunityInvitation,
  revokeCommunityInvitation
} from '../../src/lib/server/services/community-invitation';
import {
  approveCommunityJoinRequest,
  cancelCommunityJoinRequest,
  getCommunityJoinRequest,
  getPendingCommunityJoinRequests,
  rejectCommunityJoinRequest,
  requestCommunityJoin
} from '../../src/lib/server/services/community-join-request';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import {
  getCommunityDetails,
  listPublicCommunities
} from '../../src/lib/server/services/community-listing';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
import {
  getCommunitySettings,
  updateCommunitySettings
} from '../../src/lib/server/services/community-settings';
import { getCommunityMembers } from '../../src/lib/server/services/community';

const prisma = getPrisma();

const emails = {
  owner: 'deletion-owner@example.com',
  admin: 'deletion-admin@example.com',
  member: 'deletion-member@example.com',
  kicked: 'deletion-kicked@example.com',
  outsider: 'deletion-outsider@example.com',
  requester: 'deletion-requester@example.com',
  invitee: 'deletion-invitee@example.com'
};

const communityName = 'Community Deletion Integration Test';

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

// A community with an owner, an admin, a member, a removed member, a pending join request
// (the requester) and a pending invitation (the invitee).
async function seed(options: { visibility?: 'PUBLIC' | 'PRIVATE' } = {}) {
  const users = Object.fromEntries(
    await Promise.all(
      Object.entries(emails).map(async ([key, email]) => [
        key,
        await prisma.user.create({ data: { email, name: key } })
      ])
    )
  ) as Record<keyof typeof emails, { id: string }>;

  const community = await prisma.community.create({
    data: {
      name: communityName,
      visibility: options.visibility ?? 'PUBLIC',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: [
          { userId: users.owner.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.admin.id, role: 'ADMIN', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.member.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: users.kicked.id, role: 'MEMBER', status: 'REMOVED' },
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
    where: {
      userId_communityId: { userId: users.requester.id, communityId: community.id }
    }
  });

  return { users, communityId: community.id, invitationId: invitation.id, pendingRequest };
}

async function deletedAtOf(communityId: string) {
  const community = await prisma.community.findUniqueOrThrow({ where: { id: communityId } });

  return community.deletedAt;
}

async function deletedNotificationsFor(communityId: string) {
  return prisma.notification.findMany({
    where: { type: 'COMMUNITY_DELETED', resourceId: communityId },
    orderBy: { userId: 'asc' }
  });
}

describe('deleting a community: authorization', () => {
  it('lets an active owner remove the community and records when', async () => {
    const { users, communityId } = await seed();
    const before = Date.now();

    expect(await deleteCommunity({ communityId, actorId: users.owner.id })).toEqual({
      success: true
    });

    const deletedAt = await deletedAtOf(communityId);

    expect(deletedAt).not.toBeNull();
    expect(deletedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('does not let an admin remove the community', async () => {
    const { users, communityId } = await seed();

    expect(await deleteCommunity({ communityId, actorId: users.admin.id })).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(await deletedAtOf(communityId)).toBeNull();
  });

  it('does not let a regular member remove the community', async () => {
    const { users, communityId } = await seed();

    expect(await deleteCommunity({ communityId, actorId: users.member.id })).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(await deletedAtOf(communityId)).toBeNull();
  });

  it.each(['outsider', 'kicked', 'requester'] as const)(
    'does not reveal the community to a %s',
    async (who) => {
      const { users, communityId } = await seed();

      expect(await deleteCommunity({ communityId, actorId: users[who].id })).toEqual({
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      });
      expect(await deletedAtOf(communityId)).toBeNull();
    }
  );

  it('does not let a former owner who left remove the community', async () => {
    const { users, communityId } = await seed();

    await prisma.communityMembership.update({
      where: { userId_communityId: { userId: users.owner.id, communityId } },
      data: { status: 'LEFT' }
    });

    expect(await deleteCommunity({ communityId, actorId: users.owner.id })).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(await deletedAtOf(communityId)).toBeNull();
  });

  it('answers a nonexistent community with COMMUNITY_NOT_FOUND', async () => {
    const { users } = await seed();

    expect(
      await deleteCommunity({ communityId: 'does-not-exist', actorId: users.owner.id })
    ).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
  });

  it('tells the owner a repeated request is already done, without side effects', async () => {
    const { users, communityId } = await seed();

    await deleteCommunity({ communityId, actorId: users.owner.id });

    const firstDeletedAt = await deletedAtOf(communityId);
    const firstNotifications = await deletedNotificationsFor(communityId);

    expect(await deleteCommunity({ communityId, actorId: users.owner.id })).toEqual({
      success: false,
      reason: 'COMMUNITY_ALREADY_DELETED'
    });

    expect(await deletedAtOf(communityId)).toEqual(firstDeletedAt);
    expect(await deletedNotificationsFor(communityId)).toHaveLength(firstNotifications.length);
  });

  it('keeps answering FORBIDDEN or NOT_FOUND to non-owners of a removed community', async () => {
    const { users, communityId } = await seed();

    await deleteCommunity({ communityId, actorId: users.owner.id });

    expect(await deleteCommunity({ communityId, actorId: users.admin.id })).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(await deleteCommunity({ communityId, actorId: users.outsider.id })).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
  });
});

describe('deleting a community: history is preserved', () => {
  it('keeps every membership and invitation, with its status, and deletes nothing', async () => {
    const { users, communityId, invitationId } = await seed();

    const membershipsBefore = await prisma.communityMembership.findMany({
      where: { communityId },
      orderBy: { userId: 'asc' }
    });

    await deleteCommunity({ communityId, actorId: users.owner.id });

    const membershipsAfter = await prisma.communityMembership.findMany({
      where: { communityId },
      orderBy: { userId: 'asc' }
    });

    expect(membershipsAfter).toEqual(membershipsBefore);

    const invitation = await prisma.communityInvitation.findUniqueOrThrow({
      where: { id: invitationId }
    });

    expect(invitation.status).toBe('PENDING');
    expect(await prisma.community.count({ where: { id: communityId } })).toBe(1);
  });
});

describe('deleting a community: notifications', () => {
  it('notifies the other active members once, and not the actor or inactive users', async () => {
    const { users, communityId } = await seed();

    await deleteCommunity({ communityId, actorId: users.owner.id });

    const notifications = await deletedNotificationsFor(communityId);

    expect(notifications.map((notification) => notification.userId).sort()).toEqual(
      [users.admin.id, users.member.id].sort()
    );

    for (const notification of notifications) {
      expect(notification).toMatchObject({
        type: 'COMMUNITY_DELETED',
        resourceType: 'COMMUNITY',
        resourceId: communityId,
        eventKey: `community-deleted:${communityId}`,
        readAt: null
      });
    }
  });

  it('creates no notification when the removal is refused', async () => {
    const { users, communityId } = await seed();

    await deleteCommunity({ communityId, actorId: users.admin.id });
    await deleteCommunity({ communityId, actorId: users.outsider.id });

    expect(await deletedNotificationsFor(communityId)).toHaveLength(0);
  });

  it('rolls everything back when saving a notification fails', async () => {
    const { users, communityId } = await seed();
    const suffix = communityId.replace(/\W/g, '');

    // A trigger that only fires for this community, so other test files are not affected.
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION fail_deleted_${suffix}() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'forced notification failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER fail_deleted_${suffix}
      BEFORE INSERT ON "Notification"
      FOR EACH ROW
      WHEN (NEW.type = 'COMMUNITY_DELETED' AND NEW."resourceId" = '${communityId}')
      EXECUTE FUNCTION fail_deleted_${suffix}();
    `);

    try {
      await expect(deleteCommunity({ communityId, actorId: users.owner.id })).rejects.toThrow();

      // The community is still active and nobody was notified: nothing was half-done.
      expect(await deletedAtOf(communityId)).toBeNull();
      expect(await deletedNotificationsFor(communityId)).toHaveLength(0);
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER fail_deleted_${suffix} ON "Notification"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION fail_deleted_${suffix}()`);
    }

    // And once the failure is gone the same request works.
    expect(await deleteCommunity({ communityId, actorId: users.owner.id })).toEqual({
      success: true
    });
  });
});

describe('a removed community can no longer be used', () => {
  it('does not appear in listings and is hidden like one that never existed', async () => {
    const { users, communityId } = await seed();

    const listed = async () =>
      (await listPublicCommunities(users.owner.id)).some((item) => item.id === communityId);

    expect(await listed()).toBe(true);

    await deleteCommunity({ communityId, actorId: users.owner.id });

    expect(await listed()).toBe(false);
    expect(await listPublicCommunities(null)).not.toContainEqual(
      expect.objectContaining({ id: communityId })
    );

    // Not even its former members can open it.
    for (const viewer of [users.owner.id, users.admin.id, users.outsider.id, null]) {
      expect(await getCommunityDetails(communityId, viewer)).toEqual({
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      });
    }

    expect(await getCommunityMembers(communityId, users.owner.id)).toEqual({
      success: false,
      reason: 'NOT_FOUND'
    });
    expect(await getCommunitySettings(communityId)).toBeNull();
  });

  it('blocks permission checks, so settings and member management stop working', async () => {
    const { users, communityId } = await seed();

    await deleteCommunity({ communityId, actorId: users.owner.id });

    expect(
      await authorizeCommunityAction({
        userId: users.owner.id,
        communityId,
        action: 'community:edit_settings'
      })
    ).toEqual({ allowed: false, reason: 'NOT_MEMBER' });

    expect(
      await updateCommunitySettings(communityId, users.owner.id, {
        name: 'Renamed',
        description: '',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN'
      })
    ).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });

    expect(
      await removeCommunityMember({
        communityId,
        actorId: users.owner.id,
        targetUserId: users.member.id
      })
    ).toEqual({ success: false, reason: 'NOT_MEMBER' });

    const member = await prisma.communityMembership.findUniqueOrThrow({
      where: { userId_communityId: { userId: users.member.id, communityId } }
    });

    expect(member.status).toBe('ACTIVE');
    expect(await leaveCommunity(communityId, users.member.id)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
  });

  it('makes a pending invitation unusable and leaves it untouched', async () => {
    const { users, communityId, invitationId } = await seed();

    await deleteCommunity({ communityId, actorId: users.owner.id });

    expect(await acceptCommunityInvitation(invitationId, users.invitee.id)).toEqual({
      success: false,
      reason: 'INVITATION_NOT_FOUND'
    });
    expect(await rejectCommunityInvitation(invitationId, users.invitee.id)).toEqual({
      success: false,
      reason: 'INVITATION_NOT_FOUND'
    });
    expect(await revokeCommunityInvitation(invitationId, users.owner.id)).toEqual({
      success: false,
      reason: 'INVITATION_NOT_FOUND'
    });
    expect(await getCommunityInvitation(invitationId, users.invitee.id)).toEqual({
      success: false,
      reason: 'INVITATION_NOT_FOUND'
    });
    expect(await createCommunityInvitation(communityId, users.outsider.id, users.owner.id)).toEqual(
      { success: false, reason: 'COMMUNITY_NOT_FOUND' }
    );

    const invitation = await prisma.communityInvitation.findUniqueOrThrow({
      where: { id: invitationId }
    });

    expect(invitation.status).toBe('PENDING');
    expect(
      await prisma.communityMembership.count({
        where: { communityId, userId: users.invitee.id }
      })
    ).toBe(0);
    expect(await prisma.communityInvitation.count({ where: { communityId } })).toBe(1);
  });

  it('makes a pending join request unusable and leaves it untouched', async () => {
    const { users, communityId, pendingRequest } = await seed();

    await deleteCommunity({ communityId, actorId: users.owner.id });

    expect(
      await approveCommunityJoinRequest(communityId, pendingRequest.id, users.owner.id)
    ).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    expect(
      await rejectCommunityJoinRequest(communityId, pendingRequest.id, users.owner.id)
    ).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    expect(await getPendingCommunityJoinRequests(communityId, users.owner.id)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(await getCommunityJoinRequest(communityId, users.requester.id)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(await cancelCommunityJoinRequest(communityId, users.requester.id)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    const after = await prisma.communityMembership.findUniqueOrThrow({
      where: { id: pendingRequest.id }
    });

    expect(after.status).toBe('PENDING');
  });

  it('creates no new participation, not even for an open community', async () => {
    const { users, communityId } = await seed();

    await prisma.community.update({ where: { id: communityId }, data: { joinPolicy: 'OPEN' } });
    await deleteCommunity({ communityId, actorId: users.owner.id });

    expect(await requestCommunityJoin(communityId, users.outsider.id)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(
      await prisma.communityMembership.count({
        where: { communityId, userId: users.outsider.id }
      })
    ).toBe(0);
  });
});
