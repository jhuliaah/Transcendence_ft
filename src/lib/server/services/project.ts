import { getPrisma } from '../db';
import { projectSchema } from '../../schemas/project';
import { canTransition, getSubmissionProblems, type ProjectStatus } from '../../projects/lifecycle';
import { lockCommunity } from './community-lifecycle';
import { recordCommunityEvent } from './community-event';

export type CreateProjectResult =
  | {
      success: true;
      project: {
        id: string;
        communityId: string;
        authorId: string;
        title: string;
        description: string;
        status: ProjectStatus;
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
        status: ProjectStatus;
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

export type ProjectTransitionResult =
  | {
      success: true;
      project: { id: string; communityId: string; status: ProjectStatus };
    }
  | {
      success: false;
      reason:
        | 'PROJECT_NOT_FOUND'
        | 'FORBIDDEN'
        | 'NOT_ACTIVE_MEMBER'
        | 'INVALID_STATE'
        | 'INVALID_PROJECT'
        | 'CONFLICT';
      problems?: string[];
    };

type TransitionOptions = {
  from: ProjectStatus;
  to: ProjectStatus;
  eventType: string;
  // When given, the project must belong to this community (the one in the URL).
  communityId?: string;
  // The user who asks for the change. Null when the system applies it (a voting result).
  actorId: string | null;
  // Only the author may ask for the change, and must still be an active member.
  authorOnly: boolean;
  // Validations the project must pass before leaving `from`.
  validate?: (project: { title: string; description: string }) => string[];
};

// One transaction moves the project, so a failed check leaves it untouched: the community
// is locked while it is alive, the checks are repeated in the UPDATE condition, and the
// history event commits or rolls back together with the new status.
async function transitionProject(
  projectId: string,
  options: TransitionOptions
): Promise<ProjectTransitionResult> {
  if (!canTransition(options.from, options.to)) {
    throw new Error(`Invalid project transition ${options.from} -> ${options.to}`);
  }

  return getPrisma().$transaction(async (tx) => {
    const existing = await tx.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        communityId: true,
        authorId: true,
        status: true,
        title: true,
        description: true
      }
    });

    if (!existing || (options.communityId && existing.communityId !== options.communityId)) {
      return { success: false, reason: 'PROJECT_NOT_FOUND' };
    }

    if (options.authorOnly && existing.authorId !== options.actorId) {
      return { success: false, reason: 'FORBIDDEN' };
    }

    const community = await lockCommunity(tx, existing.communityId, 'SHARE');

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'PROJECT_NOT_FOUND' };
    }

    if (options.authorOnly) {
      const membership = await tx.communityMembership.findFirst({
        where: {
          communityId: existing.communityId,
          userId: existing.authorId,
          status: 'ACTIVE'
        },
        select: { id: true }
      });

      if (!membership) {
        return { success: false, reason: 'NOT_ACTIVE_MEMBER' };
      }
    }

    // Read after the lock, so a concurrent transition that already committed is seen here.
    const current = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { status: true, title: true, description: true }
    });

    if (current.status !== options.from) {
      return { success: false, reason: 'INVALID_STATE' };
    }

    const problems = options.validate?.(current) ?? [];

    if (problems.length > 0) {
      return { success: false, reason: 'INVALID_PROJECT', problems };
    }

    const updated = await tx.project.updateMany({
      where: { id: projectId, status: options.from },
      data: { status: options.to }
    });

    if (updated.count !== 1) {
      return { success: false, reason: 'CONFLICT' };
    }

    await recordCommunityEvent(tx, {
      communityId: existing.communityId,
      actorId: options.actorId,
      type: options.eventType,
      entityType: 'PROJECT',
      entityId: projectId,
      payload: { from: options.from, to: options.to }
    });

    return {
      success: true,
      project: { id: projectId, communityId: existing.communityId, status: options.to }
    };
  });
}

// DRAFT -> VOTING. Only the author, and only when the project passes every submission check.
// From here on the project can no longer be edited.
export function submitProject(projectId: string, userId: string, communityId?: string) {
  return transitionProject(projectId, {
    communityId,
    from: 'DRAFT',
    to: 'VOTING',
    eventType: 'PROJECT_SUBMITTED',
    actorId: userId,
    authorOnly: true,
    validate: getSubmissionProblems
  });
}

// APPROVED -> EXECUTION. An explicit choice of the author: neither the approval nor an
// owner or admin starts the execution.
export function startProjectExecution(projectId: string, userId: string, communityId?: string) {
  return transitionProject(projectId, {
    communityId,
    from: 'APPROVED',
    to: 'EXECUTION',
    eventType: 'PROJECT_EXECUTION_STARTED',
    actorId: userId,
    authorOnly: true
  });
}

// VOTING -> APPROVED or REJECTED. Called by the system when a voting ends, never by a user.
export function applyVotingOutcome(projectId: string, outcome: 'APPROVED' | 'REJECTED') {
  return transitionProject(projectId, {
    from: 'VOTING',
    to: outcome,
    eventType: outcome === 'APPROVED' ? 'PROJECT_APPROVED' : 'PROJECT_REJECTED',
    actorId: null,
    authorOnly: false
  });
}
