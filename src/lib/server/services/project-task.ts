import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { communityShareSchema, projectTaskSchema } from '../../schemas/project-task';
import { MAX_TASKS_PER_PROJECT } from '../../projects/tasks';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { lockProject } from './project';
import { notifyUsers } from './activity-notification';

export type ProjectTaskView = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  stack: string;
  capacity: number;
  percent: number;
};

const taskSelect = {
  id: true,
  projectId: true,
  title: true,
  description: true,
  stack: true,
  capacity: true,
  percent: true
} as const;

export type TaskFailureReason =
  | 'INVALID_INPUT'
  | 'PROJECT_NOT_FOUND'
  | 'TASK_NOT_FOUND'
  | 'FORBIDDEN'
  | 'NOT_ACTIVE_MEMBER'
  | 'NOT_DRAFT'
  | 'TOO_MANY_TASKS';

export type TaskResult =
  { success: true; task: ProjectTaskView } | { success: false; reason: TaskFailureReason };

// Tasks only change while the project is a draft, which only its author sees.
function notifyAuthor(
  tx: Prisma.TransactionClient,
  communityId: string,
  authorId: string,
  type: string,
  title: string,
  message: string
) {
  return notifyUsers(tx, [authorId], { communityId, type, title, message });
}

type Guarded<T> = { ok: true; value: T } | { ok: false; reason: TaskFailureReason };

// Every change to the tasks starts here. Inside the transaction it proves that the project
// exists in the community of the URL, that the caller is its author and still an active
// member, and that the project is still a draft, all under the locks of the community and
// of the project row. Nothing else decides whether a task may change.
async function withEditableProject<T>(
  projectId: string,
  authorId: string,
  communityId: string | undefined,
  action: (tx: Prisma.TransactionClient, communityId: string) => Promise<T>
): Promise<Guarded<T>> {
  return getPrisma().$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { communityId: true, authorId: true }
    });

    if (!project || (communityId && project.communityId !== communityId)) {
      return { ok: false, reason: 'PROJECT_NOT_FOUND' } as const;
    }

    if (project.authorId !== authorId) {
      return { ok: false, reason: 'FORBIDDEN' } as const;
    }

    const community = await lockCommunity(tx, project.communityId, 'SHARE');

    if (community.state !== 'ACTIVE') {
      return { ok: false, reason: 'PROJECT_NOT_FOUND' } as const;
    }

    await lockProject(tx, projectId);

    await lockMembership(tx, project.communityId, authorId);
    const membership = await tx.communityMembership.findFirst({
      where: { communityId: project.communityId, userId: authorId, status: 'ACTIVE' },
      select: { id: true }
    });

    if (!membership) {
      return { ok: false, reason: 'NOT_ACTIVE_MEMBER' } as const;
    }

    const current = await tx.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { status: true }
    });

    if (current.status !== 'DRAFT') {
      return { ok: false, reason: 'NOT_DRAFT' } as const;
    }

    return { ok: true, value: await action(tx, project.communityId) } as const;
  });
}

export async function addProjectTask(
  projectId: string,
  authorId: string,
  input: unknown,
  communityId?: string
): Promise<TaskResult> {
  const parsed = projectTaskSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const result = await withEditableProject(
    projectId,
    authorId,
    communityId,
    async (tx, community) => {
      const count = await tx.projectTask.count({ where: { projectId } });

      if (count >= MAX_TASKS_PER_PROJECT) {
        return null;
      }

      const task = await tx.projectTask.create({
        data: { projectId, ...parsed.data },
        select: taskSelect
      });

      await notifyAuthor(
        tx,
        community,
        authorId,
        'TASK_CREATED',
        'Tarefa criada',
        `A tarefa "${task.title}" foi adicionada ao rascunho.`
      );

      return task;
    }
  );

  if (!result.ok) {
    return { success: false, reason: result.reason };
  }

  if (!result.value) {
    return { success: false, reason: 'TOO_MANY_TASKS' };
  }

  return { success: true, task: result.value };
}

export async function updateProjectTask(
  projectId: string,
  taskId: string,
  authorId: string,
  input: unknown,
  communityId?: string
): Promise<TaskResult> {
  const parsed = projectTaskSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const result = await withEditableProject(
    projectId,
    authorId,
    communityId,
    async (tx, community) => {
      // The project is part of the condition: a task id of another project updates nothing.
      const updated = await tx.projectTask.updateMany({
        where: { id: taskId, projectId },
        data: parsed.data
      });

      if (updated.count !== 1) {
        return null;
      }

      const task = await tx.projectTask.findUniqueOrThrow({
        where: { id: taskId },
        select: taskSelect
      });

      await notifyAuthor(
        tx,
        community,
        authorId,
        'TASK_UPDATED',
        'Tarefa atualizada',
        `A tarefa "${task.title}" foi atualizada.`
      );

      return task;
    }
  );

  if (!result.ok) {
    return { success: false, reason: result.reason };
  }

  if (!result.value) {
    return { success: false, reason: 'TASK_NOT_FOUND' };
  }

  return { success: true, task: result.value };
}

export async function removeProjectTask(
  projectId: string,
  taskId: string,
  authorId: string,
  communityId?: string
): Promise<{ success: true } | { success: false; reason: TaskFailureReason }> {
  const result = await withEditableProject(
    projectId,
    authorId,
    communityId,
    async (tx, community) => {
      const removed = await tx.projectTask.deleteMany({ where: { id: taskId, projectId } });

      if (removed.count === 1) {
        await notifyAuthor(
          tx,
          community,
          authorId,
          'TASK_DELETED',
          'Tarefa removida',
          'Uma tarefa foi removida do rascunho.'
        );
      }

      return removed.count === 1;
    }
  );

  if (!result.ok) {
    return { success: false, reason: result.reason };
  }

  return result.value ? { success: true } : { success: false, reason: 'TASK_NOT_FOUND' };
}

export type CommunityShareResult =
  { success: true; communityShare: number } | { success: false; reason: TaskFailureReason };

// The share of the community is part of the distribution, so it follows the same rules as
// the tasks: only the author, only while the project is a draft, under the same locks.
export async function setProjectCommunityShare(
  projectId: string,
  authorId: string,
  input: unknown,
  communityId?: string
): Promise<CommunityShareResult> {
  const parsed = communityShareSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const result = await withEditableProject(
    projectId,
    authorId,
    communityId,
    async (tx, community) => {
      await tx.project.update({
        where: { id: projectId },
        data: { communityShare: parsed.data.communityShare }
      });

      await notifyAuthor(
        tx,
        community,
        authorId,
        'PROJECT_SHARE_UPDATED',
        'Parte da comunidade atualizada',
        `A parte da comunidade no rascunho passou para ${parsed.data.communityShare}%.`
      );

      return parsed.data.communityShare;
    }
  );

  return result.ok
    ? { success: true, communityShare: result.value }
    : { success: false, reason: result.reason };
}

// Oldest first, which is the order the author created them in.
export async function listProjectTasks(projectId: string): Promise<ProjectTaskView[]> {
  return getPrisma().projectTask.findMany({
    where: { projectId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: taskSelect
  });
}
