import { getPrisma } from '../db';
import { createCommunitySchema } from '../../schemas/community';

export type CreateCommunityResult =
  | {
      success: true;
      community: {
        id: string;
        name: string;
      };
    }
  | {
      success: false;
      reason: 'INVALID_INPUT';
    };

export async function createCommunity(
  input: unknown,
  creatorId: string
): Promise<CreateCommunityResult> {
  const parsed = createCommunitySchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const community = await getPrisma().community.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      visibility: parsed.data.visibility,
      joinPolicy: parsed.data.joinPolicy,
      memberships: {
        create: {
          userId: creatorId,
          role: 'OWNER',
          status: 'ACTIVE',
          joinedAt: new Date()
        }
      }
    },
    select: {
      id: true,
      name: true
    }
  });

  return {
    success: true,
    community
  };
}

export type GetCommunityMembersResult =
  | {
      success: true;
      members: {
        id: string;
        name: string | null;
        avatarUrl: string | null;
        role: 'OWNER' | 'ADMIN' | 'MEMBER';
        joinedAt: Date | null;
      }[];
    }
  | {
      success: false;
      reason: 'NOT_FOUND';
    };

export async function getCommunityMembers(
  communityId: string,
  userId: string
): Promise<GetCommunityMembersResult> {
  const community = await getPrisma().community.findFirst({
    where: { id: communityId, deletedAt: null },
    select: {
      visibility: true,
      memberships: {
        where: {
          status: 'ACTIVE'
        },
        select: {
          role: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              avatarUrl: true
            }
          }
        }
      }
    }
  });

  if (!community) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  const isActiveMember = community.memberships.some((membership) => membership.user.id === userId);

  if (community.visibility === 'PRIVATE' && !isActiveMember) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  return {
    success: true,
    members: community.memberships.map((membership) => ({
      id: membership.user.id,
      name: membership.user.name,
      avatarUrl: membership.user.avatarUrl,
      role: membership.role,
      joinedAt: membership.joinedAt
    }))
  };
}
