import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { lockProject } from './project';
import { notifyUsers } from './activity-notification';

export type ParticipationFailureReason =
  | 'TASK_NOT_FOUND'
  | 'PARTICIPATION_NOT_FOUND'
  | 'NOT_ACTIVE_MEMBER'
  | 'NOT_IN_EXECUTION'
  | 'FORBIDDEN'
  | 'ALREADY_PARTICIPATING'
  | 'TASK_FULL'
  | 'NOT_PENDING'
  | 'NOT_PARTICIPATING';

export type ParticipationResult =
  | { success: true; status: 'PENDING' | 'ACCEPTED' | 'REFUSED' | 'LEFT' }
  | { success: false; reason: ParticipationFailureReason };

type LockedTask = {
  id: string;
  title: string;
  capacity: number;
  project: { id: string; communityId: string; authorId: string };
};

class Refusal extends Error {
  constructor(readonly reason: ParticipationFailureReason) {
    super(reason);
  }
}

// Every change to the participations starts here. Inside one transaction it proves that the
// task exists in the community of the URL, that the community is alive, that the caller is an
// active member and that the project is in execution, all under the locks of the community,
// of the project row and of the caller's membership. The project row lock also puts every
// participation change of a project in line, so two acceptances never pass the capacity.
async function withTaskInExecution(
  taskId: string,
  userId: string,
  communityId: string | undefined,
  action: (tx: Prisma.TransactionClient, task: LockedTask) => Promise<ParticipationResult>
): Promise<ParticipationResult> {
  try {
    return await getPrisma().$transaction(async (tx) => {
      const task = await tx.projectTask.findUnique({
        where: { id: taskId },
        select: {
          id: true,
          title: true,
          capacity: true,
          project: { select: { id: true, communityId: true, authorId: true } }
        }
      });

      if (!task || (communityId && task.project.communityId !== communityId)) {
        throw new Refusal('TASK_NOT_FOUND');
      }

      const community = await lockCommunity(tx, task.project.communityId, 'SHARE');
      if (community.state !== 'ACTIVE') throw new Refusal('TASK_NOT_FOUND');

      await lockProject(tx, task.project.id);
      await assertActiveMember(tx, task.project.communityId, userId);

      // Read after the lock, so a project that just changed state is seen here.
      const project = await tx.project.findUniqueOrThrow({
        where: { id: task.project.id },
        select: { status: true }
      });
      if (project.status !== 'EXECUTION') throw new Refusal('NOT_IN_EXECUTION');

      return action(tx, task);
    });
  } catch (failure) {
    if (failure instanceof Refusal) return { success: false, reason: failure.reason };
    throw failure;
  }
}

async function assertActiveMember(
  tx: Prisma.TransactionClient,
  communityId: string,
  userId: string
) {
  await lockMembership(tx, communityId, userId);
  const membership = await tx.communityMembership.findFirst({
    where: { communityId, userId, status: 'ACTIVE' },
    select: { id: true }
  });

  if (!membership) throw new Refusal('NOT_ACTIVE_MEMBER');
}

function acceptedCount(tx: Prisma.TransactionClient, taskId: string) {
  return tx.taskParticipation.count({ where: { taskId, status: 'ACCEPTED' } });
}

// An active member asks to work on a task. The request waits for the project author; it does
// not take a place yet, but a full task takes no more requests.
export function requestTaskParticipation(taskId: string, userId: string, communityId?: string) {
  return withTaskInExecution(taskId, userId, communityId, async (tx, task) => {
    const existing = await tx.taskParticipation.findUnique({
      where: { taskId_userId: { taskId, userId } },
      select: { status: true }
    });

    if (existing && (existing.status === 'PENDING' || existing.status === 'ACCEPTED')) {
      return { success: false, reason: 'ALREADY_PARTICIPATING' };
    }

    if ((await acceptedCount(tx, taskId)) >= task.capacity) {
      return { success: false, reason: 'TASK_FULL' };
    }

    await tx.taskParticipation.upsert({
      where: { taskId_userId: { taskId, userId } },
      create: { taskId, userId },
      update: { status: 'PENDING' }
    });

    // The author may work on the project too, and needs no notice about what they just did.
    if (task.project.authorId !== userId) {
      await notifyUsers(tx, [task.project.authorId], {
        communityId: task.project.communityId,
        type: 'TASK_PARTICIPATION_REQUESTED',
        title: 'Pedido para participar de uma tarefa',
        message: `Há um novo pedido para a tarefa "${task.title}".`
      });
    }

    return { success: true, status: 'PENDING' };
  });
}

// Only the project author accepts or refuses a request. Accepting checks the capacity again,
// under the project lock, so concurrent acceptances never pass it.
export function decideTaskParticipation(
  taskId: string,
  participantId: string,
  authorId: string,
  accept: boolean,
  communityId?: string
) {
  return withTaskInExecution(taskId, authorId, communityId, async (tx, task) => {
    if (task.project.authorId !== authorId) {
      return { success: false, reason: 'FORBIDDEN' };
    }

    const participation = await tx.taskParticipation.findUnique({
      where: { taskId_userId: { taskId, userId: participantId } },
      select: { status: true }
    });

    if (!participation) return { success: false, reason: 'PARTICIPATION_NOT_FOUND' };
    if (participation.status !== 'PENDING') return { success: false, reason: 'NOT_PENDING' };

    if (accept) {
      // Who asked may have left the community since.
      await assertActiveMember(tx, task.project.communityId, participantId);

      if ((await acceptedCount(tx, taskId)) >= task.capacity) {
        return { success: false, reason: 'TASK_FULL' };
      }
    }

    const status = accept ? 'ACCEPTED' : 'REFUSED';

    await tx.taskParticipation.update({
      where: { taskId_userId: { taskId, userId: participantId } },
      data: { status }
    });

    if (participantId !== authorId) {
      await notifyUsers(tx, [participantId], {
        communityId: task.project.communityId,
        type: accept ? 'TASK_PARTICIPATION_ACCEPTED' : 'TASK_PARTICIPATION_REFUSED',
        title: accept ? 'Participação aceita' : 'Participação recusada',
        message: `Seu pedido para a tarefa "${task.title}" foi ${accept ? 'aceito' : 'recusado'}.`
      });
    }

    return { success: true, status };
  });
}

// Who participates, or still waits for an answer, leaves without asking anyone. Nobody can
// take another person out of a task.
export function leaveTask(taskId: string, userId: string, communityId?: string) {
  return withTaskInExecution(taskId, userId, communityId, async (tx, task) => {
    const updated = await tx.taskParticipation.updateMany({
      where: { taskId, userId, status: { in: ['PENDING', 'ACCEPTED'] } },
      data: { status: 'LEFT' }
    });

    if (updated.count === 0) return { success: false, reason: 'NOT_PARTICIPATING' };

    if (task.project.authorId !== userId) {
      await notifyUsers(tx, [task.project.authorId], {
        communityId: task.project.communityId,
        type: 'TASK_PARTICIPATION_LEFT',
        title: 'Saída de uma tarefa',
        message: `Uma pessoa saiu da tarefa "${task.title}".`
      });
    }

    return { success: true, status: 'LEFT' };
  });
}

export type TaskParticipantView = { userId: string; name: string };

export type ProjectTaskWithPeople = {
  id: string;
  title: string;
  description: string;
  stack: string;
  capacity: number;
  percent: number;
  participants: TaskParticipantView[];
  // Only filled for the project author: the requests waiting for an answer.
  pending: TaskParticipantView[];
  myStatus: 'PENDING' | 'ACCEPTED' | 'REFUSED' | 'LEFT' | null;
};

export type ProjectPage = {
  id: string;
  communityId: string;
  title: string;
  description: string;
  status: 'DRAFT' | 'VOTING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'EXECUTION';
  communityShare: number;
  authorId: string;
  authorName: string;
  tasks: ProjectTaskWithPeople[];
};

// What an active member sees of a project that left the draft. Drafts belong to their author
// and keep their own pages; any other state is shown to the whole community.
export async function getProjectPage(
  projectId: string,
  communityId: string,
  userId: string
): Promise<ProjectPage | null> {
  const prisma = getPrisma();
  const membership = await prisma.communityMembership.findFirst({
    where: { communityId, userId, status: 'ACTIVE', community: { deletedAt: null } },
    select: { id: true }
  });
  if (!membership) return null;

  const project = await prisma.project.findFirst({
    where: { id: projectId, communityId, status: { not: 'DRAFT' } },
    select: {
      id: true,
      communityId: true,
      title: true,
      description: true,
      status: true,
      communityShare: true,
      authorId: true,
      author: { select: { name: true } },
      tasks: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          title: true,
          description: true,
          stack: true,
          capacity: true,
          percent: true,
          participations: {
            where: { status: { in: ['PENDING', 'ACCEPTED'] } },
            orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
            select: { userId: true, status: true, user: { select: { name: true } } }
          }
        }
      }
    }
  });
  if (!project) return null;

  const mine = await prisma.taskParticipation.findMany({
    where: { userId, task: { projectId } },
    select: { taskId: true, status: true }
  });
  const isAuthor = project.authorId === userId;
  const person = (row: { userId: string; user: { name: string | null } }) => ({
    userId: row.userId,
    name: row.user.name ?? 'Membro'
  });

  return {
    id: project.id,
    communityId: project.communityId,
    title: project.title,
    description: project.description,
    status: project.status,
    communityShare: project.communityShare,
    authorId: project.authorId,
    authorName: project.author.name ?? 'Membro',
    tasks: project.tasks.map(({ participations, ...task }) => ({
      ...task,
      participants: participations.filter((row) => row.status === 'ACCEPTED').map(person),
      pending: isAuthor ? participations.filter((row) => row.status === 'PENDING').map(person) : [],
      myStatus: mine.find((row) => row.taskId === task.id)?.status ?? null
    }))
  };
}
