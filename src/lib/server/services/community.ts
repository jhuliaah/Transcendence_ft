import { getPrisma } from '../db';
import { createCommunitySchema } from '../../schemas/community';
import { RULES_KIND } from '../../governance/events';
import { DEFAULT_RULESET, rulesetSchema } from '../../governance/ruleset';
import { ARENIUM_USER_ID } from '../system-user';
import { isPublicNameTaken } from './community-name';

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
      reason: 'INVALID_INPUT' | 'NAME_TAKEN';
    };

// Creates the community and its first rules (event 4100, version 1) in one transaction, so a
// community never exists without rules. The system user signs the rules, as it signs results.
export async function createCommunity(
  input: unknown,
  creatorId: string,
  rules: unknown = DEFAULT_RULESET
): Promise<CreateCommunityResult> {
  const parsed = createCommunitySchema.safeParse(input);
  const parsedRules = rulesetSchema.safeParse(rules);

  if (!parsed.success || !parsedRules.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const community = await getPrisma().$transaction(async (tx) => {
    if (parsed.data.visibility === 'PUBLIC' && (await isPublicNameTaken(tx, parsed.data.name))) {
      return null;
    }

    const created = await tx.community.create({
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

    await tx.event.create({
      data: {
        communityId: created.id,
        authorId: ARENIUM_USER_ID,
        kind: RULES_KIND,
        tags: [['h', created.id]],
        content: JSON.stringify(parsedRules.data)
      }
    });

    return created;
  });

  if (!community) {
    return { success: false, reason: 'NAME_TAKEN' };
  }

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
