import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { createNotifications } from './notification';

// Notifications about projects, tasks and votings. Each one is written inside the transaction
// of the action, so it only exists if the action was saved, and each links to the community.

export type ActivityNotice = {
  communityId: string;
  type: string;
  title: string;
  message: string;
  // The same key is never delivered twice to a person. Left out for actions that may repeat.
  eventKey?: string;
};

// Only who is still an active member is told: someone who left or was removed keeps their
// projects and requests in the history, but no longer follows what happens in the community.
export async function notifyUsers(
  tx: Prisma.TransactionClient,
  userIds: string[],
  notice: ActivityNotice
): Promise<void> {
  if (userIds.length === 0) return;

  const members = await tx.communityMembership.findMany({
    where: { communityId: notice.communityId, status: 'ACTIVE', userId: { in: userIds } },
    select: { userId: true }
  });

  await sendNotice(
    tx,
    members.map((member) => member.userId),
    notice
  );
}

// Every active member, except the person who acted (none when the system did it).
export async function notifyMembers(
  tx: Prisma.TransactionClient,
  actorId: string | null,
  notice: ActivityNotice
): Promise<void> {
  const members = await tx.communityMembership.findMany({
    where: {
      communityId: notice.communityId,
      status: 'ACTIVE',
      ...(actorId && { userId: { not: actorId } })
    },
    select: { userId: true }
  });

  await sendNotice(
    tx,
    members.map((member) => member.userId),
    notice
  );
}

async function sendNotice(
  tx: Prisma.TransactionClient,
  userIds: string[],
  notice: ActivityNotice
): Promise<void> {
  await createNotifications(tx, {
    userIds,
    type: notice.type,
    title: notice.title,
    message: notice.message,
    eventKey: notice.eventKey ?? `${notice.type}:${randomUUID()}`,
    resourceType: 'COMMUNITY',
    resourceId: notice.communityId
  });
}
