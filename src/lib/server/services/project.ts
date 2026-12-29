import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { projectSchema } from '../../schemas/project';
import { canTransition, getSubmissionProblems, type ProjectStatus } from '../../projects/lifecycle';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { recordCommunityEvent } from './community-event';
import { notifyMembers, notifyUsers } from './activity-notification';
import type { Ruleset } from '../../governance/ruleset';
import { getCurrentRuleset } from './current-ruleset';
import { NoEligibleVotersError, openProposal } from './proposal';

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
    await lockCommunity(tx, communityId, 'SHARE');
    await lockMembership(tx, communityId, authorId);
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

    await notifyUsers(tx, [authorId], {
      communityId,
      type: 'PROJECT_CREATED',
      title: 'Rascunho criado',
      message: `O rascunho do projeto "${project.title}" foi criado.`,
      eventKey: `project-created:${project.id}`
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
      reason:
        | 'INVALID_INPUT'
        | 'PROJECT_NOT_FOUND'
        | 'FORBIDDEN'
        | 'NOT_ACTIVE_MEMBER'
        | 'NOT_DRAFT'
        | 'CONFLICT';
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
        communityId: true,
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

    // Someone who left, or a community that was removed, can no longer change the draft.
    const community = await lockCommunity(tx, existing.communityId, 'SHARE');

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'PROJECT_NOT_FOUND' };
    }

    await lockMembership(tx, existing.communityId, authorId);
    const membership = await tx.communityMembership.findFirst({
      where: { communityId: existing.communityId, userId: authorId, status: 'ACTIVE' },
      select: { id: true }
    });

    if (!membership) {
      return { success: false, reason: 'NOT_ACTIVE_MEMBER' };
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

    await notifyUsers(tx, [authorId], {
      communityId: project.communityId,
      type: 'PROJECT_UPDATED',
      title: 'Rascunho atualizado',
      message: `O rascunho do projeto "${project.title}" foi atualizado.`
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
      communityShare: true,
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
        | 'NO_ELIGIBLE_VOTERS'
        | 'CONFLICT';
      problems?: string[];
    };

type TransitioningProject = {
  id: string;
  communityId: string;
  authorId: string;
  title: string;
  description: string;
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
  // Validations the project must pass before leaving `from`. Runs after the locks.
  validate?: (tx: Prisma.TransactionClient, project: TransitioningProject) => Promise<string[]>;
  // Runs in the same transaction after the status changed. If it throws, everything rolls
  // back, including the new status.
  afterUpdate?: (tx: Prisma.TransactionClient, project: TransitioningProject) => Promise<void>;
};

// Locks the project row until the end of the transaction. The submission and every change to
// the tasks of a draft take this lock, so they never overlap: a task cannot be added while
// the project is being submitted, and the submission always sees the final list.
export async function lockProject(tx: Prisma.TransactionClient, projectId: string) {
  await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${projectId} FOR UPDATE`;
}

// Moves the project inside the caller's transaction, so a failed check leaves it untouched:
// the community is locked while it is alive, the checks are repeated in the UPDATE condition,
// and the history event commits or rolls back together with the new status.
export async function transitionProjectInTx(
  tx: Prisma.TransactionClient,
  projectId: string,
  options: TransitionOptions
): Promise<ProjectTransitionResult> {
  if (!canTransition(options.from, options.to)) {
    throw new Error(`Invalid project transition ${options.from} -> ${options.to}`);
  }

  const existing = await tx.project.findUnique({
    where: { id: projectId },
    select: { id: true, communityId: true, authorId: true }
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
    await lockMembership(tx, existing.communityId, existing.authorId);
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

  await lockProject(tx, projectId);

  // Read after the locks, so a concurrent transition that already committed is seen here.
  const current = await tx.project.findUniqueOrThrow({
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

  if (current.status !== options.from) {
    return { success: false, reason: 'INVALID_STATE' };
  }

  const problems = (await options.validate?.(tx, current)) ?? [];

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

  await options.afterUpdate?.(tx, current);

  return {
    success: true,
    project: { id: projectId, communityId: existing.communityId, status: options.to }
  };
}

async function transitionProject(
  projectId: string,
  options: TransitionOptions
): Promise<ProjectTransitionResult> {
  try {
    return await getPrisma().$transaction((tx) => transitionProjectInTx(tx, projectId, options));
  } catch (error) {
    // The transaction was undone, so the project is still a draft.
    if (error instanceof NoEligibleVotersError) {
      return { success: false, reason: 'NO_ELIGIBLE_VOTERS' };
    }

    throw error;
  }
}

// What the proposal copies from the draft besides its text. Read after the project row is
// locked, so no task can change between the checks and the copy.
async function loadDistribution(tx: Prisma.TransactionClient, projectId: string) {
  const project = await tx.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { communityShare: true }
  });
  const tasks = await tx.projectTask.findMany({
    where: { projectId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { title: true, description: true, stack: true, capacity: true, percent: true }
  });

  return { communityShare: project.communityShare, tasks };
}

// DRAFT -> VOTING. Only the author, and only when the project passes every submission check:
// valid text, at least one task, tasks plus community adding up to 100% and a community
// share that respects the minimum of the community rules. It opens the voting (event 4110,
// proposal and frozen list of voters) in the same transaction: either everything happens or
// the project stays a draft. From here on the project can no longer be edited.
export function submitProject(projectId: string, userId: string, communityId?: string) {
  // The rules and the distribution read for the checks are the ones the proposal copies.
  let ruleset: Ruleset | undefined;
  let distribution: Awaited<ReturnType<typeof loadDistribution>> | undefined;

  return transitionProject(projectId, {
    communityId,
    from: 'DRAFT',
    to: 'VOTING',
    eventType: 'PROJECT_SUBMITTED',
    actorId: userId,
    authorOnly: true,
    validate: async (tx, project) => {
      ruleset = await getCurrentRuleset(tx, project.communityId);
      distribution = await loadDistribution(tx, project.id);

      return getSubmissionProblems(
        { ...project, communityShare: distribution.communityShare },
        distribution.tasks,
        ruleset.minCommunityShare
      );
    },
    afterUpdate: async (tx, project) => {
      if (!ruleset || !distribution) {
        throw new Error('The submission checks must run before the voting opens');
      }

      await openProposal(tx, {
        communityId: project.communityId,
        authorId: project.authorId,
        projectId: project.id,
        ruleset,
        body: {
          type: 'project',
          projectId: project.id,
          title: project.title,
          description: project.description,
          communityShare: distribution.communityShare,
          tasks: distribution.tasks.map(({ percent, ...task }) => ({ ...task, share: percent }))
        }
      });
    }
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
    authorOnly: true,
    afterUpdate: (tx, project) =>
      notifyMembers(tx, userId, {
        communityId: project.communityId,
        type: 'PROJECT_EXECUTION_STARTED',
        title: 'Projeto em execução',
        message: `O projeto "${project.title}" entrou em execução.`,
        eventKey: `project-execution:${project.id}`
      })
  });
}

const RESULT_EVENT_TYPES = {
  APPROVED: 'PROJECT_APPROVED',
  REJECTED: 'PROJECT_REJECTED',
  EXPIRED: 'PROJECT_EXPIRED'
} as const;

// VOTING -> APPROVED, REJECTED or EXPIRED. Called by the system, inside the transaction that
// closes the voting, never by a user.
export function applyProjectResult(
  tx: Prisma.TransactionClient,
  projectId: string,
  outcome: keyof typeof RESULT_EVENT_TYPES
) {
  return transitionProjectInTx(tx, projectId, {
    from: 'VOTING',
    to: outcome,
    eventType: RESULT_EVENT_TYPES[outcome],
    actorId: null,
    authorOnly: false
  });
}
