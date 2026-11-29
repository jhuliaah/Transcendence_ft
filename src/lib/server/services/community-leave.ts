import { getPrisma } from '../db';

export type LeaveCommunityResult =
  | {
      success: true;
    }
  | {
      success: false;
      reason:
        | 'COMMUNITY_NOT_FOUND'
        | 'MEMBERSHIP_NOT_FOUND'
        | 'MEMBERSHIP_NOT_ACTIVE'
        | 'LAST_OWNER'
        | 'CONFLICT';
    };

export async function leaveCommunity(
  communityId: string,
  userId: string
): Promise<LeaveCommunityResult> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const communities = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM "Community"
      WHERE id = ${communityId}
      FOR UPDATE
    `;

    if (communities.length === 0) {
      return {
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      };
    }

    const membership = await tx.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId,
          communityId
        }
      },
      select: {
        id: true,
        role: true,
        status: true
      }
    });

    if (!membership) {
      return {
        success: false,
        reason: 'MEMBERSHIP_NOT_FOUND'
      };
    }

    if (membership.status !== 'ACTIVE') {
      return {
        success: false,
        reason: 'MEMBERSHIP_NOT_ACTIVE'
      };
    }

    if (membership.role === 'OWNER') {
      const otherOwners = await tx.communityMembership.count({
        where: {
          communityId,
          userId: { not: userId },
          role: 'OWNER',
          status: 'ACTIVE'
        }
      });

      if (otherOwners === 0) {
        return {
          success: false,
          reason: 'LAST_OWNER'
        };
      }
    }

    const updated = await tx.communityMembership.updateMany({
      where: {
        id: membership.id,
        status: 'ACTIVE'
      },
      data: {
        status: 'LEFT',
        joinedAt: null
      }
    });

    if (updated.count !== 1) {
      return {
        success: false,
        reason: 'CONFLICT'
      };
    }

    return {
      success: true
    };
  });
}
