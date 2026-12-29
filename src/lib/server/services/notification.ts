import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';

export interface CreateNotificationsInput {
  userIds: string[];
  type: string;
  title: string;
  message: string;
  eventKey: string;
  resourceType?: string;
  resourceId?: string;
}

export async function createNotifications(
  tx: Prisma.TransactionClient,
  input: CreateNotificationsInput
): Promise<void> {
  const userIds = [...new Set(input.userIds)];

  if (userIds.length === 0) return;

  await tx.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      type: input.type,
      title: input.title,
      message: input.message,
      eventKey: input.eventKey,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null
    })),
    skipDuplicates: true
  });
}

export async function getNotifications(userId: string, limit = 50) {
  const prisma = getPrisma();

  const safeLimit = Math.min(Math.max(Math.trunc(limit) || 1, 1), 100);

  return prisma.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: safeLimit
  });
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const prisma = getPrisma();

  return prisma.notification.count({
    where: {
      userId,
      readAt: null
    }
  });
}

export async function markNotificationAsRead(
  notificationId: string,
  userId: string
): Promise<boolean> {
  const prisma = getPrisma();

  const result = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId,
      readAt: null
    },
    data: {
      readAt: new Date()
    }
  });

  return result.count === 1;
}

export async function markAllNotificationsAsRead(userId: string): Promise<number> {
  const prisma = getPrisma();

  const result = await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null
    },
    data: {
      readAt: new Date()
    }
  });

  return result.count;
}
