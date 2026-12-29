import type { Prisma } from '../generated/prisma/client';

// Who leaves or is removed from a community also leaves its tasks. Otherwise the place would
// stay taken forever: only the participant can leave a task, and only while an active member.
// Call it after the membership stopped being ACTIVE, in the same transaction, so an acceptance
// that was waiting for that membership finds it inactive and one that won is released here.
export async function releaseCommunityTasks(
  tx: Prisma.TransactionClient,
  communityId: string,
  userId: string
): Promise<void> {
  await tx.taskParticipation.updateMany({
    where: {
      userId,
      status: { in: ['PENDING', 'ACCEPTED'] },
      task: { project: { communityId } }
    },
    data: { status: 'LEFT' }
  });
}
