// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import {
  createNotifications,
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead
} from '../../src/lib/server/services/notification';

import { createTestUser } from './helpers/users';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();

const testEmails = ['notification-user-1@example.com', 'notification-user-2@example.com'];

async function createFixture() {
  const [user1, user2] = await Promise.all(testEmails.map((email) => createTestUser(email)));

  return { user1, user2 };
}

async function createTestNotification(userId: string, eventKey: string) {
  await prisma.$transaction((tx) =>
    createNotifications(tx, {
      userIds: [userId],
      type: 'TEST_NOTIFICATION',
      title: 'Test notification',
      message: 'This is a test notification.',
      eventKey,
      resourceType: 'community',
      resourceId: 'community-test'
    })
  );
}

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails });
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails });
  await prisma.$disconnect();
});

describe('notification creation', () => {
  it('creates one notification for each recipient', async () => {
    const { user1, user2 } = await createFixture();

    await prisma.$transaction((tx) =>
      createNotifications(tx, {
        userIds: [user1.id, user2.id],
        type: 'TEST_NOTIFICATION',
        title: 'New notification',
        message: 'A notification was created.',
        eventKey: 'event-multiple-recipients'
      })
    );

    const notifications = await prisma.notification.findMany({
      where: {
        userId: { in: [user1.id, user2.id] },
        eventKey: 'event-multiple-recipients'
      }
    });

    expect(notifications).toHaveLength(2);
    expect(notifications.map((notification) => notification.userId).sort()).toEqual(
      [user1.id, user2.id].sort()
    );
  });

  it('does not create duplicate notifications for the same event', async () => {
    const { user1 } = await createFixture();

    await createTestNotification(user1.id, 'event-idempotency');
    await createTestNotification(user1.id, 'event-idempotency');

    const count = await prisma.notification.count({
      where: {
        userId: user1.id,
        eventKey: 'event-idempotency'
      }
    });

    expect(count).toBe(1);
  });

  it('prevents duplicate notifications when the same event is created concurrently', async () => {
    const { user1 } = await createFixture();

    await Promise.all(
      Array.from({ length: 10 }, () =>
        createTestNotification(user1.id, 'event-concurrent-idempotency')
      )
    );

    const count = await prisma.notification.count({
      where: {
        userId: user1.id,
        eventKey: 'event-concurrent-idempotency'
      }
    });

    expect(count).toBe(1);
  });

  it('rolls back notification creation when the transaction fails', async () => {
    const { user1 } = await createFixture();

    await expect(
      prisma.$transaction(async (tx) => {
        await createNotifications(tx, {
          userIds: [user1.id],
          type: 'TEST_NOTIFICATION',
          title: 'Will be rolled back',
          message: 'This notification must not persist.',
          eventKey: 'event-rollback'
        });

        throw new Error('Simulated domain operation failure');
      })
    ).rejects.toThrow('Simulated domain operation failure');

    const count = await prisma.notification.count({
      where: {
        userId: user1.id,
        eventKey: 'event-rollback'
      }
    });

    expect(count).toBe(0);
  });
});

describe('notification listing and isolation', () => {
  it('returns only notifications belonging to the requested user', async () => {
    const { user1, user2 } = await createFixture();

    await createTestNotification(user1.id, 'event-user-1');
    await createTestNotification(user2.id, 'event-user-2');

    const notifications = await getNotifications(user1.id);

    expect(notifications).toHaveLength(1);
    expect(notifications[0].userId).toBe(user1.id);
    expect(notifications[0].eventKey).toBe('event-user-1');
  });

  it('returns the most recent notifications first', async () => {
    const { user1 } = await createFixture();

    await createTestNotification(user1.id, 'event-old');
    await new Promise((resolve) => setTimeout(resolve, 20));
    await createTestNotification(user1.id, 'event-new');

    const notifications = await getNotifications(user1.id);

    expect(notifications.map((notification) => notification.eventKey)).toEqual([
      'event-new',
      'event-old'
    ]);
  });

  it('counts only unread notifications belonging to the requested user', async () => {
    const { user1, user2 } = await createFixture();

    await createTestNotification(user1.id, 'event-unread-1');
    await createTestNotification(user1.id, 'event-unread-2');
    await createTestNotification(user2.id, 'event-other-user');

    const notification = await prisma.notification.findFirstOrThrow({
      where: {
        userId: user1.id,
        eventKey: 'event-unread-1'
      }
    });

    await markNotificationAsRead(notification.id, user1.id);

    expect(await getUnreadNotificationCount(user1.id)).toBe(1);
    expect(await getUnreadNotificationCount(user2.id)).toBe(1);
  });
});

describe('markNotificationAsRead', () => {
  it('does not allow a user to mark another user notification as read', async () => {
    const { user1, user2 } = await createFixture();

    await createTestNotification(user1.id, 'event-private-notification');

    const notification = await prisma.notification.findFirstOrThrow({
      where: {
        userId: user1.id,
        eventKey: 'event-private-notification'
      }
    });

    const result = await markNotificationAsRead(notification.id, user2.id);

    expect(result).toBe(false);

    const unchanged = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id }
    });

    expect(unchanged.readAt).toBeNull();
  });

  it('allows only one successful update when marking the same notification concurrently', async () => {
    const { user1 } = await createFixture();

    await createTestNotification(user1.id, 'event-concurrent-read');

    const notification = await prisma.notification.findFirstOrThrow({
      where: {
        userId: user1.id,
        eventKey: 'event-concurrent-read'
      }
    });

    const results = await Promise.all([
      markNotificationAsRead(notification.id, user1.id),
      markNotificationAsRead(notification.id, user1.id)
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);

    const updated = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id }
    });

    expect(updated.readAt).toBeInstanceOf(Date);
  });
});

describe('markAllNotificationsAsRead', () => {
  it('marks all unread notifications belonging to the requested user', async () => {
    const { user1, user2 } = await createFixture();

    await createTestNotification(user1.id, 'event-bulk-1');
    await createTestNotification(user1.id, 'event-bulk-2');
    await createTestNotification(user2.id, 'event-bulk-other-user');

    const count = await markAllNotificationsAsRead(user1.id);

    expect(count).toBe(2);
    expect(await getUnreadNotificationCount(user1.id)).toBe(0);
    expect(await getUnreadNotificationCount(user2.id)).toBe(1);
  });

  it('handles concurrent individual and bulk read operations without losing updates', async () => {
    const { user1 } = await createFixture();

    await Promise.all([
      createTestNotification(user1.id, 'event-race-1'),
      createTestNotification(user1.id, 'event-race-2'),
      createTestNotification(user1.id, 'event-race-3')
    ]);

    const notification = await prisma.notification.findFirstOrThrow({
      where: {
        userId: user1.id,
        eventKey: 'event-race-1'
      }
    });

    const [individualResult, bulkResult] = await Promise.all([
      markNotificationAsRead(notification.id, user1.id),
      markAllNotificationsAsRead(user1.id)
    ]);

    expect(Number(individualResult) + bulkResult).toBe(3);
    expect(await getUnreadNotificationCount(user1.id)).toBe(0);
  });

  it('returns zero when all notifications are already read', async () => {
    const { user1 } = await createFixture();

    await createTestNotification(user1.id, 'event-already-read');

    await markAllNotificationsAsRead(user1.id);

    expect(await markAllNotificationsAsRead(user1.id)).toBe(0);
  });
});
