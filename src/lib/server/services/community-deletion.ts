import { getPrisma } from '../db';
import { can } from '../permissions/community-permissions';
import { lockCommunity } from './community-lifecycle';
import { createNotifications } from './notification';

export type DeleteCommunityResult =
  | { success: true }
  | {
      success: false;
      reason: 'COMMUNITY_NOT_FOUND' | 'FORBIDDEN' | 'COMMUNITY_ALREADY_DELETED' | 'CONFLICT';
    };

type DeleteCommunityParams = {
  communityId: string;
  actorId: string;
};

// Soft delete: the community row and everything that points to it (memberships, invitations,
// notifications...) are kept. Only `Community.deletedAt` is set. Every other service checks
// that column under the same row lock, so nothing can be created or changed afterwards.
//
// Pending invitations and join requests are intentionally left as they are: they are history
// and they stop being usable because their community is no longer active, not because we
// rewrote their status.
export async function deleteCommunity({
  communityId,
  actorId
}: DeleteCommunityParams): Promise<DeleteCommunityResult> {
  // The removal, its authorization and its notifications are one transaction: either all of
  // it is saved or none of it is, so nobody is notified about a removal that did not happen.
  return getPrisma().$transaction(async (tx) => {
    // Exclusive lock: waits for in-flight dependent writes and blocks new ones until commit.
    const community = await lockCommunity(tx, communityId, 'UPDATE');

    if (community.state === 'NOT_FOUND') {
      return { success: false, reason: 'COMMUNITY_NOT_FOUND' } as const;
    }

    // Authorization is checked under the lock, so a role change cannot slip in between the
    // check and the update. Memberships of a removed community still exist, which lets us
    // answer a repeated request from the owner consistently (see COMMUNITY_ALREADY_DELETED).
    const membership = await tx.communityMembership.findUnique({
      where: { userId_communityId: { userId: actorId, communityId } },
      select: { role: true, status: true }
    });

    // Not an active member: do not reveal anything about the community.
    if (!membership || membership.status !== 'ACTIVE') {
      return { success: false, reason: 'COMMUNITY_NOT_FOUND' } as const;
    }

    if (!can(membership.role, 'community:delete')) {
      return { success: false, reason: 'FORBIDDEN' } as const;
    }

    if (community.state === 'DELETED') {
      return { success: false, reason: 'COMMUNITY_ALREADY_DELETED' } as const;
    }

    // Conditional update: it only touches a community that is still active.
    const updated = await tx.community.updateMany({
      where: { id: communityId, deletedAt: null },
      data: { deletedAt: new Date() }
    });

    if (updated.count !== 1) {
      return { success: false, reason: 'CONFLICT' } as const;
    }

    const members = await tx.communityMembership.findMany({
      where: { communityId, status: 'ACTIVE', userId: { not: actorId } },
      select: { userId: true }
    });

    // One removal per community, so the event key never repeats: createNotifications ignores
    // duplicates on (userId, eventKey), which also covers any retry of this same removal.
    await createNotifications(tx, {
      userIds: members.map((member) => member.userId),
      type: 'COMMUNITY_DELETED',
      title: 'Comunidade removida',
      message: `A comunidade "${community.name}" foi removida pelo proprietário.`,
      eventKey: `community-deleted:${communityId}`,
      resourceType: 'COMMUNITY',
      resourceId: communityId
    });

    return { success: true } as const;
  });
}
