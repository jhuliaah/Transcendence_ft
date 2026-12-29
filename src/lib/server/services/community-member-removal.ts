import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { authorizeCommunityAction, type AuthorizationResult } from './community-access';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { createNotifications } from './notification';
import { releaseCommunityTasks } from './task-release';
import { can, canManageMember, type CommunityRole } from '../permissions/community-permissions';

const ROLES: readonly CommunityRole[] = ['OWNER', 'ADMIN', 'MEMBER'];

export type RemoveCommunityMemberResult =
  | { success: true }
  | {
      success: false;
      reason: Extract<AuthorizationResult, { allowed: false }>['reason'];
    };

type RemoveCommunityMemberParams = {
  communityId: string;
  actorId: string;
  targetUserId: string;
};

// Authorization is part of this operation on purpose: who may remove whom depends on the
// roles of both users (an ADMIN cannot remove an OWNER), so it cannot be left to the caller.
export async function removeCommunityMember({
  communityId,
  actorId,
  targetUserId
}: RemoveCommunityMemberParams): Promise<RemoveCommunityMemberResult> {
  const authorization = await authorizeCommunityAction({
    userId: actorId,
    communityId,
    action: 'member:remove',
    targetUserId
  });

  if (!authorization.allowed) {
    return { success: false, reason: authorization.reason };
  }

  // The removal and its notifications are written in one transaction: either both are
  // saved or neither is, so nobody is notified about a removal that did not happen.
  return getPrisma().$transaction(async (tx) => {
    // Shared lock: members cannot be removed once the community itself has been removed.
    // The authorization above ran before this lock, so a removal that won the race shows up
    // here as a community that is no longer active.
    const community = await lockCommunity(tx, communityId);

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'NOT_MEMBER' } as const;
    }

    // The permission is checked again on the locked membership of who removes: the check
    // above ran before the transaction, and that person may have been removed since.
    const actor = await lockMembership(tx, communityId, actorId);

    if (!actor) {
      return { success: false, reason: 'NOT_MEMBER' } as const;
    }

    if (!can(actor.role, 'member:remove')) {
      return { success: false, reason: 'FORBIDDEN' } as const;
    }

    // The membership row is kept with status REMOVED instead of being deleted, so there is a
    // record of the removal. The join date is cleared, as when a member leaves. `removedAt`
    // stays until a manager lets the person back in.
    // Only an ACTIVE membership that this actor may manage can be updated, which also guards
    // against the target changing between the permission check and this update.
    const updated = await tx.communityMembership.updateMany({
      where: {
        userId: targetUserId,
        communityId,
        status: 'ACTIVE',
        role: { in: ROLES.filter((role) => canManageMember(actor.role, role)) }
      },
      data: { status: 'REMOVED', joinedAt: null, removedAt: new Date() }
    });

    if (updated.count === 0) {
      return { success: false, reason: 'TARGET_NOT_FOUND' } as const;
    }

    await releaseCommunityTasks(tx, communityId, targetUserId);
    await notifyMemberRemoved(tx, { communityId, actorId, targetUserId });

    return { success: true } as const;
  });
}

async function notifyMemberRemoved(
  tx: Prisma.TransactionClient,
  { communityId, actorId, targetUserId }: RemoveCommunityMemberParams
): Promise<void> {
  const [membership, community, managers] = await Promise.all([
    tx.communityMembership.findUniqueOrThrow({
      where: { userId_communityId: { userId: targetUserId, communityId } },
      select: { id: true, updatedAt: true }
    }),
    tx.community.findUniqueOrThrow({
      where: { id: communityId },
      select: { name: true }
    }),
    // The other owners and admins, so the team knows a member was removed.
    // The actor is left out: they already know.
    tx.communityMembership.findMany({
      where: {
        communityId,
        status: 'ACTIVE',
        role: { in: ['OWNER', 'ADMIN'] },
        userId: { not: actorId }
      },
      select: { userId: true }
    })
  ]);

  // updatedAt changes on every removal, so a member who rejoins and is removed again
  // gets a new notification instead of being deduplicated against the old one.
  const eventKey = `community-member-removed:${membership.id}:${membership.updatedAt.getTime()}`;

  await createNotifications(tx, {
    userIds: [targetUserId],
    type: 'COMMUNITY_MEMBER_REMOVED_SELF',
    title: 'Você foi removido de uma comunidade',
    message: `Você foi removido da comunidade "${community.name}".`,
    eventKey,
    resourceType: 'COMMUNITY',
    resourceId: communityId
  });

  await createNotifications(tx, {
    userIds: managers.map((manager) => manager.userId),
    type: 'COMMUNITY_MEMBER_REMOVED',
    title: 'Membro removido da comunidade',
    message: `Um membro foi removido da comunidade "${community.name}".`,
    eventKey,
    resourceType: 'COMMUNITY',
    resourceId: communityId
  });
}
