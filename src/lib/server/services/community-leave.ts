import type { Prisma } from '../generated/prisma/client';
import { getPrisma } from '../db';
import { lockCommunity } from './community-lifecycle';
import { createNotifications } from './notification';
import { releaseCommunityTasks } from './task-release';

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
    // A removed community cannot be left: its memberships are history only.
    const community = await lockCommunity(tx, communityId, 'UPDATE');

    if (community.state !== 'ACTIVE') {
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
        status: true,
        updatedAt: true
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

    await releaseCommunityTasks(tx, communityId, userId);

    const administrators = await tx.communityMembership.findMany({
      where: {
        communityId,
        userId: { not: userId },
        status: 'ACTIVE',
        role: { in: ['OWNER', 'ADMIN'] }
      },
      select: {
        userId: true
      }
    });

    await createNotifications(tx as Prisma.TransactionClient, {
      userIds: administrators.map((membership) => membership.userId),
      type: 'COMMUNITY_MEMBER_LEFT',
      title: 'Membro saiu da comunidade',
      message: 'Um membro saiu da comunidade.',
      eventKey: `community-member-left:${membership.id}:${membership.updatedAt.getTime()}`,
      resourceType: 'COMMUNITY',
      resourceId: communityId
    });

    return {
      success: true
    };
  });
}
