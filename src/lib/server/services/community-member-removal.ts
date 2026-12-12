import { getPrisma } from '../db';
import { authorizeCommunityAction, type AuthorizationResult } from './community-access';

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

  // The membership row is kept with status REMOVED instead of being deleted, so there is a
  // record of the removal. The join date is cleared, as when a member leaves.
  // Only an ACTIVE, non-owner membership can be updated, which also guards against the
  // target changing between the permission check and this update.
  const updated = await getPrisma().communityMembership.updateMany({
    where: {
      userId: targetUserId,
      communityId,
      status: 'ACTIVE',
      role: { not: 'OWNER' }
    },
    data: { status: 'REMOVED', joinedAt: null }
  });

  if (updated.count === 0) {
    return { success: false, reason: 'TARGET_NOT_FOUND' };
  }

  return { success: true };
}
