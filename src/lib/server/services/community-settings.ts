import { Prisma } from '../generated/prisma/client';
import { getPrisma } from '../db';
import { updateCommunitySettingsSchema } from '../../schemas/community';
import { lockCommunity } from './community-lifecycle';
import { isPublicNameTaken } from './community-name';
import { createNotifications } from './notification';

export type CommunitySettings = {
  id: string;
  name: string;
  description: string | null;
  visibility: 'PUBLIC' | 'PRIVATE';
  joinPolicy: 'OPEN' | 'APPROVAL';
};

const settingsSelect = {
  id: true,
  name: true,
  description: true,
  visibility: true,
  joinPolicy: true
} as const;

export type UpdateCommunitySettingsResult =
  | { success: true; community: CommunitySettings }
  | { success: false; reason: 'INVALID_INPUT' | 'COMMUNITY_NOT_FOUND' | 'NAME_TAKEN' };

export async function getCommunitySettings(communityId: string): Promise<CommunitySettings | null> {
  return getPrisma().community.findFirst({
    where: { id: communityId, deletedAt: null },
    select: settingsSelect
  });
}

export async function updateCommunitySettings(
  communityId: string,
  userId: string,
  input: unknown
): Promise<UpdateCommunitySettingsResult> {
  const parsed = updateCommunitySettingsSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      // A removed community cannot be edited.
      const locked = await lockCommunity(tx, communityId, 'UPDATE');

      if (locked.state !== 'ACTIVE') {
        return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
      }

      const current = await tx.community.findUnique({
        where: { id: communityId },
        select: settingsSelect
      });

      if (!current) {
        return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
      }

      const data = {
        name: parsed.data.name,
        description: parsed.data.description || null,
        visibility: parsed.data.visibility,
        joinPolicy: parsed.data.joinPolicy
      };

      const hasChanges =
        current.name !== data.name ||
        current.description !== data.description ||
        current.visibility !== data.visibility ||
        current.joinPolicy !== data.joinPolicy;

      if (!hasChanges) {
        return { success: true, community: current };
      }

      // Only a new name, or a community that becomes public, can take a name. Communities that
      // already shared one before this rule can still change everything else.
      const takesName =
        data.visibility === 'PUBLIC' &&
        (current.visibility !== 'PUBLIC' || current.name !== data.name);

      if (takesName && (await isPublicNameTaken(tx, data.name, communityId))) {
        return { success: false, reason: 'NAME_TAKEN' };
      }

      const updatedCommunity = await tx.community.update({
        where: { id: communityId },
        data,
        select: {
          ...settingsSelect,
          updatedAt: true
        }
      });

      const { updatedAt, ...community } = updatedCommunity;

      const activeMembers = await tx.communityMembership.findMany({
        where: {
          communityId,
          status: 'ACTIVE',
          userId: { not: userId }
        },
        select: {
          userId: true
        }
      });

      await createNotifications(tx, {
        userIds: activeMembers.map((membership) => membership.userId),
        type: 'COMMUNITY_SETTINGS_UPDATED',
        title: 'Configurações da comunidade alteradas',
        message: `As configurações da comunidade "${community.name}" foram atualizadas.`,
        eventKey: `community-settings-updated:${communityId}:${updatedAt.getTime()}`,
        resourceType: 'COMMUNITY',
        resourceId: communityId
      });

      return { success: true, community };
    });
  } catch (error) {
    // P2025: the community was deleted between the permission check and the update.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
    }

    throw error;
  }
}
