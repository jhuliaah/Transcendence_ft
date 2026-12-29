import type { Prisma } from '../generated/prisma/client';
import { notifyUsers } from './activity-notification';

// Who leaves or is removed from a community also leaves its tasks. Otherwise the place would
// stay taken forever: only the participant can leave a task, and only while an active member.
// Call it after the membership stopped being ACTIVE, in the same transaction, so an acceptance
// that was waiting for that membership finds it inactive and one that won is released here.
// The authors are told, as when someone leaves a single task.
export async function releaseCommunityTasks(
  tx: Prisma.TransactionClient,
  communityId: string,
  userId: string
): Promise<void> {
  const released = await tx.taskParticipation.updateManyAndReturn({
    where: {
      userId,
      status: { in: ['PENDING', 'ACCEPTED'] },
      task: { project: { communityId } }
    },
    data: { status: 'LEFT' },
    select: { task: { select: { title: true, project: { select: { authorId: true } } } } }
  });

  for (const { task } of released) {
    await notifyUsers(tx, [task.project.authorId], {
      communityId,
      type: 'TASK_PARTICIPATION_LEFT',
      title: 'Saída de uma tarefa',
      message: `Uma pessoa saiu da tarefa "${task.title}".`
    });
  }
}
