import { Prisma } from '../generated/prisma/client';
import { getPrisma } from '../db';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { createNotifications } from './notification';

const INVITATION_VALIDITY_DAYS = 7;

export type CommunityInvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REVOKED';

export type CreateCommunityInvitationResult =
  | {
      success: true;
      invitation: {
        id: string;
        status: CommunityInvitationStatus;
        createdAt: Date;
        expiresAt: Date;
      };
    }
  | {
      success: false;
      reason:
        | 'COMMUNITY_NOT_FOUND'
        | 'FORBIDDEN'
        | 'USER_NOT_FOUND'
        | 'ALREADY_MEMBER'
        | 'ALREADY_PENDING'
        | 'CONFLICT';
    };

export type GetCommunityInvitationResult =
  | {
      success: true;
      invitation: {
        id: string;
        status: CommunityInvitationStatus;
        createdAt: Date;
        expiresAt: Date;
        community: {
          id: string;
          name: string;
        };
      };
    }
  | {
      success: false;
      reason: 'INVITATION_NOT_FOUND';
    };

export type AcceptCommunityInvitationResult =
  | {
      success: true;
      membership: {
        communityId: string;
        userId: string;
        role: 'MEMBER';
        status: 'ACTIVE';
      };
    }
  | {
      success: false;
      reason:
        | 'INVITATION_NOT_FOUND'
        | 'INVITATION_NOT_PENDING'
        | 'INVITATION_EXPIRED'
        | 'ALREADY_MEMBER'
        | 'CONFLICT';
    };

export type RejectCommunityInvitationResult =
  | { success: true }
  | {
      success: false;
      reason: 'INVITATION_NOT_FOUND' | 'INVITATION_NOT_PENDING' | 'CONFLICT';
    };

export type RevokeCommunityInvitationResult =
  | { success: true }
  | {
      success: false;
      reason: 'INVITATION_NOT_FOUND' | 'FORBIDDEN' | 'INVITATION_NOT_PENDING' | 'CONFLICT';
    };

async function notifyInvitationEvent(
  tx: Prisma.TransactionClient,
  input: {
    recipientId: string;
    actorId: string;
    invitationId: string;
    type: string;
    title: string;
    message: string;
  }
): Promise<void> {
  if (input.recipientId === input.actorId) return;

  await createNotifications(tx, {
    userIds: [input.recipientId],
    type: input.type,
    title: input.title,
    message: input.message,
    eventKey: `community-invitation:${input.invitationId}:${input.type.toLowerCase()}`,
    resourceType: 'COMMUNITY_INVITATION',
    resourceId: input.invitationId
  });
}

function isAuthorizedManager(membership: { role: string; status: string } | null): boolean {
  return (
    !!membership && membership.status === 'ACTIVE' && ['OWNER', 'ADMIN'].includes(membership.role)
  );
}

export async function createCommunityInvitation(
  communityId: string,
  invitedUserId: string,
  actorId: string
): Promise<CreateCommunityInvitationResult> {
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      // Shared lock: no invitation can be created once the community has been removed.
      const community = await lockCommunity(tx, communityId);

      if (community.state !== 'ACTIVE') {
        return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
      }

      await lockMembership(tx, communityId, actorId);
      const actorMembership = await tx.communityMembership.findUnique({
        where: {
          userId_communityId: { userId: actorId, communityId }
        },
        select: { role: true, status: true }
      });

      if (!isAuthorizedManager(actorMembership)) {
        return { success: false, reason: 'FORBIDDEN' };
      }

      const invitedUser = await tx.user.findUnique({
        where: { id: invitedUserId },
        select: { id: true }
      });

      if (!invitedUser) {
        return { success: false, reason: 'USER_NOT_FOUND' };
      }

      const membership = await tx.communityMembership.findUnique({
        where: {
          userId_communityId: {
            userId: invitedUserId,
            communityId
          }
        },
        select: { status: true }
      });

      if (membership?.status === 'ACTIVE') {
        return { success: false, reason: 'ALREADY_MEMBER' };
      }

      const now = new Date();

      const existingInvitation = await tx.communityInvitation.findFirst({
        where: {
          communityId,
          invitedUserId,
          status: 'PENDING'
        },
        select: {
          id: true,
          expiresAt: true
        }
      });

      if (existingInvitation) {
        if (existingInvitation.expiresAt > now) {
          return { success: false, reason: 'ALREADY_PENDING' };
        }

        await tx.communityInvitation.updateMany({
          where: {
            id: existingInvitation.id,
            status: 'PENDING',
            expiresAt: { lte: now }
          },
          data: { status: 'REVOKED' }
        });
      }

      const expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + INVITATION_VALIDITY_DAYS);

      const invitation = await tx.communityInvitation.create({
        data: {
          communityId,
          invitedById: actorId,
          invitedUserId,
          expiresAt
        },
        select: {
          id: true,
          status: true,
          createdAt: true,
          expiresAt: true
        }
      });

      await notifyInvitationEvent(tx, {
        recipientId: invitedUserId,
        actorId,
        invitationId: invitation.id,
        type: 'COMMUNITY_INVITATION_RECEIVED',
        title: 'Novo convite para comunidade',
        message: `Você recebeu um convite para participar da comunidade ${community.name}.`
      });

      return { success: true, invitation };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { success: false, reason: 'ALREADY_PENDING' };
    }

    throw error;
  }
}

export async function getCommunityInvitation(
  invitationId: string,
  userId: string
): Promise<GetCommunityInvitationResult> {
  const prisma = getPrisma();

  const invitation = await prisma.communityInvitation.findFirst({
    where: {
      id: invitationId,
      invitedUserId: userId,
      // An invitation to a removed community is not usable, so it is not shown either.
      community: { deletedAt: null }
    },
    select: {
      id: true,
      status: true,
      createdAt: true,
      expiresAt: true,
      community: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });

  if (!invitation) {
    return { success: false, reason: 'INVITATION_NOT_FOUND' };
  }

  return { success: true, invitation };
}

export async function getPendingInvitationId(
  communityId: string,
  userId: string
): Promise<string | null> {
  const invitation = await getPrisma().communityInvitation.findFirst({
    where: {
      communityId,
      invitedUserId: userId,
      status: 'PENDING',
      expiresAt: { gt: new Date() }
    },
    select: { id: true }
  });

  return invitation?.id ?? null;
}

export async function acceptCommunityInvitation(
  invitationId: string,
  userId: string
): Promise<AcceptCommunityInvitationResult> {
  const prisma = getPrisma();
  const now = new Date();

  try {
    return await prisma.$transaction(async (tx) => {
      const invitation = await tx.communityInvitation.findFirst({
        where: {
          id: invitationId,
          invitedUserId: userId
        },
        select: {
          id: true,
          communityId: true,
          invitedById: true,
          status: true,
          expiresAt: true,
          community: {
            select: { name: true }
          }
        }
      });

      if (!invitation) {
        return { success: false, reason: 'INVITATION_NOT_FOUND' };
      }

      // Shared lock: accepting cannot complete after the community was removed, and the
      // invitation of a removed community behaves as if it did not exist.
      const community = await lockCommunity(tx, invitation.communityId);

      if (community.state !== 'ACTIVE') {
        return { success: false, reason: 'INVITATION_NOT_FOUND' };
      }

      if (invitation.status !== 'PENDING') {
        return { success: false, reason: 'INVITATION_NOT_PENDING' };
      }

      if (invitation.expiresAt <= now) {
        return { success: false, reason: 'INVITATION_EXPIRED' };
      }

      const membership = await tx.communityMembership.findUnique({
        where: {
          userId_communityId: {
            userId,
            communityId: invitation.communityId
          }
        },
        select: {
          id: true,
          status: true
        }
      });

      if (membership?.status === 'ACTIVE') {
        return { success: false, reason: 'ALREADY_MEMBER' };
      }

      const claimedInvitation = await tx.communityInvitation.updateMany({
        where: {
          id: invitationId,
          invitedUserId: userId,
          status: 'PENDING',
          expiresAt: { gt: now }
        },
        data: { status: 'ACCEPTED' }
      });

      if (claimedInvitation.count !== 1) {
        return { success: false, reason: 'CONFLICT' };
      }

      if (membership) {
        const updatedMembership = await tx.communityMembership.updateMany({
          where: {
            id: membership.id,
            status: { in: ['PENDING', 'REJECTED', 'REMOVED', 'LEFT'] }
          },
          data: {
            role: 'MEMBER',
            status: 'ACTIVE',
            joinedAt: new Date(),
            removedAt: null
          }
        });

        if (updatedMembership.count !== 1) {
          throw new Error('MEMBERSHIP_UPDATE_CONFLICT');
        }
      } else {
        await tx.communityMembership.create({
          data: {
            userId,
            communityId: invitation.communityId,
            role: 'MEMBER',
            status: 'ACTIVE',
            joinedAt: new Date()
          }
        });
      }

      await notifyInvitationEvent(tx, {
        recipientId: invitation.invitedById,
        actorId: userId,
        invitationId,
        type: 'COMMUNITY_INVITATION_ACCEPTED',
        title: 'Convite aceito',
        message: `Seu convite para participar da comunidade ${invitation.community.name} foi aceito.`
      });

      return {
        success: true,
        membership: {
          communityId: invitation.communityId,
          userId,
          role: 'MEMBER',
          status: 'ACTIVE'
        }
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { success: false, reason: 'CONFLICT' };
    }

    if (error instanceof Error && error.message === 'MEMBERSHIP_UPDATE_CONFLICT') {
      return { success: false, reason: 'CONFLICT' };
    }

    throw error;
  }
}

export async function rejectCommunityInvitation(
  invitationId: string,
  userId: string
): Promise<RejectCommunityInvitationResult> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.communityInvitation.findFirst({
      where: {
        id: invitationId,
        invitedUserId: userId
      },
      select: {
        id: true,
        communityId: true,
        invitedById: true,
        status: true,
        community: {
          select: { name: true }
        }
      }
    });

    if (!invitation) {
      return { success: false, reason: 'INVITATION_NOT_FOUND' };
    }

    const community = await lockCommunity(tx, invitation.communityId);

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'INVITATION_NOT_FOUND' };
    }

    if (invitation.status !== 'PENDING') {
      return { success: false, reason: 'INVITATION_NOT_PENDING' };
    }

    const result = await tx.communityInvitation.updateMany({
      where: {
        id: invitationId,
        invitedUserId: userId,
        status: 'PENDING'
      },
      data: { status: 'REJECTED' }
    });

    if (result.count !== 1) {
      return { success: false, reason: 'CONFLICT' };
    }

    await notifyInvitationEvent(tx, {
      recipientId: invitation.invitedById,
      actorId: userId,
      invitationId,
      type: 'COMMUNITY_INVITATION_REJECTED',
      title: 'Convite recusado',
      message: `Seu convite para participar da comunidade ${invitation.community.name} foi recusado.`
    });

    return { success: true };
  });
}

export async function revokeCommunityInvitation(
  invitationId: string,
  actorId: string
): Promise<RevokeCommunityInvitationResult> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.communityInvitation.findUnique({
      where: { id: invitationId },
      select: {
        id: true,
        communityId: true,
        invitedUserId: true,
        status: true,
        community: {
          select: { name: true }
        }
      }
    });

    if (!invitation) {
      return { success: false, reason: 'INVITATION_NOT_FOUND' };
    }

    const community = await lockCommunity(tx, invitation.communityId);

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'INVITATION_NOT_FOUND' };
    }

    await lockMembership(tx, invitation.communityId, actorId);
    const actorMembership = await tx.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: actorId,
          communityId: invitation.communityId
        }
      },
      select: { role: true, status: true }
    });

    if (!isAuthorizedManager(actorMembership)) {
      return { success: false, reason: 'FORBIDDEN' };
    }

    if (invitation.status !== 'PENDING') {
      return { success: false, reason: 'INVITATION_NOT_PENDING' };
    }

    const result = await tx.communityInvitation.updateMany({
      where: {
        id: invitationId,
        status: 'PENDING'
      },
      data: { status: 'REVOKED' }
    });

    if (result.count !== 1) {
      return { success: false, reason: 'CONFLICT' };
    }

    await notifyInvitationEvent(tx, {
      recipientId: invitation.invitedUserId,
      actorId,
      invitationId,
      type: 'COMMUNITY_INVITATION_REVOKED',
      title: 'Convite revogado',
      message: `Seu convite para participar da comunidade ${invitation.community.name} foi revogado.`
    });

    return { success: true };
  });
}
