import { getPrisma } from '../db';
import { projectSchema } from '../../schemas/project';

export type CreateProjectResult =
  | {
      success: true;
      project: {
        id: string;
        communityId: string;
        authorId: string;
        title: string;
        description: string;
        status: 'DRAFT';
      };
    }
  | {
      success: false;
      reason: 'INVALID_INPUT' | 'COMMUNITY_NOT_FOUND' | 'NOT_ACTIVE_MEMBER';
    };

export async function createProject(
  input: unknown,
  communityId: string,
  authorId: string
): Promise<CreateProjectResult> {
  const parsed = projectSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  return getPrisma().$transaction(async (tx) => {
    const membership = await tx.communityMembership.findFirst({
      where: {
        communityId,
        userId: authorId,
        status: 'ACTIVE',
        community: {
          deletedAt: null
        }
      },
      select: {
        id: true
      }
    });

    if (!membership) {
      const community = await tx.community.findFirst({
        where: {
          id: communityId,
          deletedAt: null
        },
        select: {
          id: true
        }
      });

      return {
        success: false,
        reason: community ? 'NOT_ACTIVE_MEMBER' : 'COMMUNITY_NOT_FOUND'
      };
    }

    const project = await tx.project.create({
      data: {
        communityId,
        authorId,
        title: parsed.data.title,
        description: parsed.data.description
      },
      select: {
        id: true,
        communityId: true,
        authorId: true,
        title: true,
        description: true,
        status: true
      }
    });

    return {
      success: true,
      project
    };
  });
}

export type UpdateProjectResult =
  | {
      success: true;
      project: {
        id: string;
        communityId: string;
        authorId: string;
        title: string;
        description: string;
        status: 'DRAFT';
      };
    }
  | {
      success: false;
      reason: 'INVALID_INPUT' | 'PROJECT_NOT_FOUND' | 'FORBIDDEN' | 'NOT_DRAFT' | 'CONFLICT';
    };

export async function updateProject(
  projectId: string,
  authorId: string,
  input: unknown
): Promise<UpdateProjectResult> {
  const parsed = projectSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  return getPrisma().$transaction(async (tx) => {
    const existing = await tx.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        authorId: true,
        status: true
      }
    });

    if (!existing) {
      return { success: false, reason: 'PROJECT_NOT_FOUND' };
    }

    if (existing.authorId !== authorId) {
      return { success: false, reason: 'FORBIDDEN' };
    }

    if (existing.status !== 'DRAFT') {
      return { success: false, reason: 'NOT_DRAFT' };
    }

    // The condition is repeated in the update to prevent editing a project
    // whose status or ownership changed after the initial read.
    const updated = await tx.project.updateMany({
      where: {
        id: projectId,
        authorId,
        status: 'DRAFT'
      },
      data: {
        title: parsed.data.title,
        description: parsed.data.description
      }
    });

    if (updated.count !== 1) {
      return { success: false, reason: 'CONFLICT' };
    }

    const project = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        id: true,
        communityId: true,
        authorId: true,
        title: true,
        description: true,
        status: true
      }
    });

    return {
      success: true,
      project
    };
  });
}

export async function getProjectForEditing(projectId: string, userId: string) {
  const project = await getPrisma().project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      communityId: true,
      authorId: true,
      title: true,
      description: true,
      status: true,
      community: {
        select: {
          name: true,
          deletedAt: true
        }
      }
    }
  });

  if (!project || project.community.deletedAt) {
    return { success: false as const, reason: 'NOT_FOUND' as const };
  }

  if (project.authorId !== userId) {
    return { success: false as const, reason: 'FORBIDDEN' as const };
  }

  if (project.status !== 'DRAFT') {
    return { success: false as const, reason: 'NOT_DRAFT' as const };
  }

  return {
    success: true as const,
    project
  };
}

export async function getMyCommunityDrafts(communityId: string, userId: string) {
  return getPrisma().project.findMany({
    where: {
      communityId,
      authorId: userId,
      status: 'DRAFT',
      community: {
        deletedAt: null
      }
    },
    orderBy: {
      updatedAt: 'desc'
    },
    select: {
      id: true,
      title: true,
      updatedAt: true
    }
  });
}
