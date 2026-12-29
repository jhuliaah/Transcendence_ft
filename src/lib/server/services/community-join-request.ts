import { Prisma } from '../generated/prisma/client';
import { getPrisma } from '../db';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { createNotifications } from './notification';

type MembershipStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'REMOVED' | 'LEFT';

type JoinRequest = {
  id: string;
  status: MembershipStatus;
};

export type RequestCommunityJoinResult =
  | {
      success: true;
      request: JoinRequest;
    }
  | {
      success: false;
      reason:
        | 'COMMUNITY_NOT_FOUND'
        | 'OPEN_COMMUNITY'
        | 'ALREADY_PENDING'
        | 'ALREADY_MEMBER'
        | 'CONFLICT';
    };

export type GetCommunityJoinRequestResult =
  | {
      success: true;
      request: {
        status: MembershipStatus;
        createdAt: Date;
        updatedAt: Date;
      } | null;
    }
  | {
      success: false;
      reason: 'COMMUNITY_NOT_FOUND';
    };

export type CancelCommunityJoinRequestResult =
  | {
      success: true;
    }
  | {
      success: false;
      reason: 'COMMUNITY_NOT_FOUND' | 'REQUEST_NOT_FOUND' | 'REQUEST_NOT_PENDING';
    };

export type GetPendingCommunityJoinRequestsResult =
  | {
      success: true;
      requests: {
        id: string;
        createdAt: Date;
        user: {
          id: string;
          name: string | null;
          avatarUrl: string | null;
        };
      }[];
    }
  | {
      success: false;
      reason: 'COMMUNITY_NOT_FOUND' | 'FORBIDDEN';
    };

export type ManageCommunityJoinRequestResult =
  | {
      success: true;
    }
  | {
      success: false;
      reason: 'COMMUNITY_NOT_FOUND' | 'FORBIDDEN' | 'REQUEST_NOT_FOUND' | 'REQUEST_NOT_PENDING';
    };

type ManagerMembership = {
  role: string;
  status: string;
} | null;

function isAuthorizedManager(membership: ManagerMembership): boolean {
  return (
    !!membership && membership.status === 'ACTIVE' && ['OWNER', 'ADMIN'].includes(membership.role)
  );
}

async function canManageCommunityJoinRequests(
  communityId: string,
  userId: string
): Promise<'COMMUNITY_NOT_FOUND' | 'FORBIDDEN' | null> {
  const prisma = getPrisma();

  const community = await prisma.community.findFirst({
    where: { id: communityId, deletedAt: null },
    select: { id: true }
  });

  if (!community) {
    return 'COMMUNITY_NOT_FOUND';
  }

  const membership = await prisma.communityMembership.findUnique({
    where: {
      userId_communityId: {
        userId,
        communityId
      }
    },
    select: {
      role: true,
      status: true
    }
  });

  return isAuthorizedManager(membership) ? null : 'FORBIDDEN';
}

async function getManagerUserIds(
  tx: Prisma.TransactionClient,
  communityId: string
): Promise<string[]> {
  const managers = await tx.communityMembership.findMany({
    where: {
      communityId,
      status: 'ACTIVE',
      role: { in: ['OWNER', 'ADMIN'] }
    },
    select: {
      userId: true
    }
  });

  return managers.map((manager) => manager.userId);
}

function getExistingRequestResult(status: MembershipStatus): RequestCommunityJoinResult {
  switch (status) {
    case 'PENDING':
      return { success: false, reason: 'ALREADY_PENDING' };

    case 'ACTIVE':
      return { success: false, reason: 'ALREADY_MEMBER' };

    case 'REJECTED':
    case 'REMOVED':
    case 'LEFT':
      return { success: false, reason: 'CONFLICT' };
  }
}

export async function requestCommunityJoin(
  communityId: string,
  userId: string
): Promise<RequestCommunityJoinResult> {
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      // Shared lock: a removal in progress finishes first, and a removed community is rejected.
      const locked = await lockCommunity(tx, communityId);

      if (locked.state !== 'ACTIVE') {
        return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
      }

      const community = await tx.community.findUniqueOrThrow({
        where: { id: communityId },
        select: {
          id: true,
          name: true,
          visibility: true,
          joinPolicy: true
        }
      });

      const existing = await tx.communityMembership.findUnique({
        where: {
          userId_communityId: { userId, communityId }
        },
        select: {
          id: true,
          status: true,
          removedAt: true
        }
      });

      if (existing?.status === 'PENDING' || existing?.status === 'ACTIVE') {
        return getExistingRequestResult(existing.status);
      }

      // A private community is entered by invitation only, whatever its join policy says. The
      // answer is the same as for a community that does not exist, as on its page.
      if (community.visibility === 'PRIVATE') {
        return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
      }

      // Who was removed comes back only if a manager agrees, even when the entry is open.
      const wasRemoved = existing?.status === 'REMOVED' || Boolean(existing?.removedAt);
      const targetStatus = community.joinPolicy === 'OPEN' && !wasRemoved ? 'ACTIVE' : 'PENDING';

      if (existing) {
        const updated = await tx.communityMembership.updateMany({
          where: {
            id: existing.id,
            status: { in: ['REJECTED', 'REMOVED', 'LEFT'] }
          },
          data: {
            status: targetStatus,
            role: 'MEMBER',
            joinedAt: targetStatus === 'ACTIVE' ? new Date() : null
          }
        });

        if (updated.count !== 1) {
          const current = await tx.communityMembership.findUnique({
            where: {
              userId_communityId: { userId, communityId }
            },
            select: { status: true }
          });

          if (current) {
            return getExistingRequestResult(current.status);
          }

          return { success: false, reason: 'CONFLICT' };
        }
      } else {
        await tx.communityMembership.create({
          data: {
            userId,
            communityId,
            role: 'MEMBER',
            status: targetStatus,
            joinedAt: targetStatus === 'ACTIVE' ? new Date() : null
          }
        });
      }

      const membership = await tx.communityMembership.findUniqueOrThrow({
        where: {
          userId_communityId: { userId, communityId }
        },
        select: {
          id: true,
          status: true,
          updatedAt: true
        }
      });

      if (targetStatus === 'PENDING') {
        const managerIds = await getManagerUserIds(tx, communityId);

        await createNotifications(tx, {
          userIds: managerIds.filter((managerId) => managerId !== userId),
          type: 'COMMUNITY_JOIN_REQUEST_RECEIVED',
          title: 'Nova solicitação de entrada',
          message: `Um usuário solicitou entrada na comunidade ${community.name}.`,
          eventKey: `community-join-request:${membership.id}:${membership.updatedAt.getTime()}:received`,
          resourceType: 'COMMUNITY',
          resourceId: communityId
        });
      }

      return {
        success: true,
        request: {
          id: membership.id,
          status: membership.status as MembershipStatus
        }
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const current = await prisma.communityMembership.findUnique({
        where: {
          userId_communityId: { userId, communityId }
        },
        select: { status: true }
      });

      if (current) {
        return getExistingRequestResult(current.status as MembershipStatus);
      }

      return { success: false, reason: 'CONFLICT' };
    }

    throw error;
  }
}

export async function getCommunityJoinRequest(
  communityId: string,
  userId: string
): Promise<GetCommunityJoinRequestResult> {
  const prisma = getPrisma();

  const community = await prisma.community.findFirst({
    where: { id: communityId, deletedAt: null },
    select: { id: true }
  });

  if (!community) {
    return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
  }

  const membership = await prisma.communityMembership.findUnique({
    where: {
      userId_communityId: { userId, communityId }
    },
    select: {
      status: true,
      createdAt: true,
      updatedAt: true
    }
  });

  return {
    success: true,
    request: membership as GetCommunityJoinRequestResult extends { success: true; request: infer T }
      ? T
      : never
  };
}

export async function cancelCommunityJoinRequest(
  communityId: string,
  userId: string
): Promise<CancelCommunityJoinRequestResult> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const locked = await lockCommunity(tx, communityId);

    if (locked.state !== 'ACTIVE') {
      return { success: false, reason: 'COMMUNITY_NOT_FOUND' } as const;
    }

    // The request of someone who was removed goes back to REMOVED instead of being deleted.
    // Deleting it would erase the removal, and an open community would let them straight in.
    const restored = await tx.communityMembership.updateMany({
      where: { userId, communityId, status: 'PENDING', removedAt: { not: null } },
      data: { status: 'REMOVED' }
    });

    if (restored.count === 1) {
      return { success: true } as const;
    }

    const deleted = await tx.communityMembership.deleteMany({
      where: {
        userId,
        communityId,
        status: 'PENDING',
        removedAt: null
      }
    });

    if (deleted.count === 1) {
      return { success: true } as const;
    }

    const existing = await tx.communityMembership.findUnique({
      where: {
        userId_communityId: { userId, communityId }
      },
      select: { status: true }
    });

    if (!existing) {
      return { success: false, reason: 'REQUEST_NOT_FOUND' } as const;
    }

    return {
      success: false,
      reason: 'REQUEST_NOT_PENDING'
    } as const;
  });
}

export async function getPendingCommunityJoinRequests(
  communityId: string,
  userId: string
): Promise<GetPendingCommunityJoinRequestsResult> {
  const prisma = getPrisma();

  const authorizationError = await canManageCommunityJoinRequests(communityId, userId);

  if (authorizationError) {
    return {
      success: false,
      reason: authorizationError
    };
  }

  const requests = await prisma.communityMembership.findMany({
    where: {
      communityId,
      status: 'PENDING'
    },
    orderBy: {
      createdAt: 'asc'
    },
    select: {
      id: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          avatarUrl: true
        }
      }
    }
  });

  return {
    success: true,
    requests
  };
}

async function manageCommunityJoinRequest(
  communityId: string,
  requestId: string,
  userId: string,
  action: 'APPROVE' | 'REJECT'
): Promise<ManageCommunityJoinRequestResult> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    // Shared lock: approving or rejecting cannot complete after the community was removed.
    const community = await lockCommunity(tx, communityId);

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
    }

    await lockMembership(tx, communityId, userId);
    const actorMembership = await tx.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId,
          communityId
        }
      },
      select: {
        role: true,
        status: true
      }
    });

    if (!isAuthorizedManager(actorMembership)) {
      return { success: false, reason: 'FORBIDDEN' };
    }

    const request = await tx.communityMembership.findFirst({
      where: {
        id: requestId,
        communityId
      },
      select: {
        id: true,
        userId: true,
        status: true,
        updatedAt: true
      }
    });

    if (!request) {
      return { success: false, reason: 'REQUEST_NOT_FOUND' };
    }

    if (request.status !== 'PENDING') {
      return { success: false, reason: 'REQUEST_NOT_PENDING' };
    }

    const updated = await tx.communityMembership.updateMany({
      where: {
        id: requestId,
        communityId,
        status: 'PENDING'
      },
      data:
        action === 'APPROVE'
          ? {
              status: 'ACTIVE',
              joinedAt: new Date(),
              removedAt: null
            }
          : {
              status: 'REJECTED'
            }
    });

    if (updated.count !== 1) {
      return { success: false, reason: 'REQUEST_NOT_PENDING' };
    }

    await createNotifications(tx, {
      userIds: [request.userId],
      type:
        action === 'APPROVE'
          ? 'COMMUNITY_JOIN_REQUEST_APPROVED'
          : 'COMMUNITY_JOIN_REQUEST_REJECTED',
      title: action === 'APPROVE' ? 'Solicitação aprovada' : 'Solicitação recusada',
      message:
        action === 'APPROVE'
          ? `Sua solicitação para entrar na comunidade ${community.name} foi aprovada.`
          : `Sua solicitação para entrar na comunidade ${community.name} foi recusada.`,
      eventKey: `community-join-request:${request.id}:${request.updatedAt.getTime()}:${action.toLowerCase()}`,
      resourceType: 'COMMUNITY',
      resourceId: communityId
    });

    return { success: true };
  });
}

export async function approveCommunityJoinRequest(
  communityId: string,
  requestId: string,
  userId: string
): Promise<ManageCommunityJoinRequestResult> {
  return manageCommunityJoinRequest(communityId, requestId, userId, 'APPROVE');
}

export async function rejectCommunityJoinRequest(
  communityId: string,
  requestId: string,
  userId: string
): Promise<ManageCommunityJoinRequestResult> {
  return manageCommunityJoinRequest(communityId, requestId, userId, 'REJECT');
}
