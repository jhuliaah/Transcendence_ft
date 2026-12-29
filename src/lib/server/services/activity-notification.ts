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

export async function notifyUsers(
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

  await notifyUsers(
    tx,
    members.map((member) => member.userId),
    notice
  );
}
