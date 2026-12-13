import { beforeEach, describe, expect, it, vi } from 'vitest';

const { notificationCreateMany, notificationFindMany, notificationCount, notificationUpdateMany } =
  vi.hoisted(() => ({
    notificationCreateMany: vi.fn(),
    notificationFindMany: vi.fn(),
    notificationCount: vi.fn(),
    notificationUpdateMany: vi.fn()
  }));

vi.mock('../db', () => ({
  getPrisma: () => ({
    notification: {
      findMany: notificationFindMany,
      count: notificationCount,
      updateMany: notificationUpdateMany
    }
  })
}));

import {
  createNotifications,
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead
} from './notification';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createNotifications', () => {
  it('creates one notification for each recipient', async () => {
    const tx = {
      notification: {
        createMany: notificationCreateMany
      }
    };

    notificationCreateMany.mockResolvedValue({ count: 2 });

    await createNotifications(tx as never, {
      userIds: ['user-1', 'user-2'],
      type: 'COMMUNITY_INVITATION_RECEIVED',
      title: 'New invitation',
      message: 'You have received a community invitation.',
      eventKey: 'invitation-1:received',
      resourceType: 'community',
      resourceId: 'community-1'
    });

    expect(notificationCreateMany).toHaveBeenCalledWith({
      data: [
        {
          userId: 'user-1',
          type: 'COMMUNITY_INVITATION_RECEIVED',
          title: 'New invitation',
          message: 'You have received a community invitation.',
          eventKey: 'invitation-1:received',
          resourceType: 'community',
          resourceId: 'community-1'
        },
        {
          userId: 'user-2',
          type: 'COMMUNITY_INVITATION_RECEIVED',
          title: 'New invitation',
          message: 'You have received a community invitation.',
          eventKey: 'invitation-1:received',
          resourceType: 'community',
          resourceId: 'community-1'
        }
      ],
      skipDuplicates: true
    });
  });

  it('removes duplicate recipient IDs', async () => {
    const tx = {
      notification: {
        createMany: notificationCreateMany
      }
    };

    notificationCreateMany.mockResolvedValue({ count: 1 });

    await createNotifications(tx as never, {
      userIds: ['user-1', 'user-1', 'user-2', 'user-1'],
      type: 'TEST',
      title: 'Title',
      message: 'Message',
      eventKey: 'event-1'
    });

    expect(notificationCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ userId: 'user-1' }),
        expect.objectContaining({ userId: 'user-2' })
      ],
      skipDuplicates: true
    });
  });

  it('does not execute a database operation when there are no recipients', async () => {
    const tx = {
      notification: {
        createMany: notificationCreateMany
      }
    };

    await createNotifications(tx as never, {
      userIds: [],
      type: 'TEST',
      title: 'Title',
      message: 'Message',
      eventKey: 'event-1'
    });

    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('uses null for optional resource references', async () => {
    const tx = {
      notification: {
        createMany: notificationCreateMany
      }
    };

    notificationCreateMany.mockResolvedValue({ count: 1 });

    await createNotifications(tx as never, {
      userIds: ['user-1'],
      type: 'TEST',
      title: 'Title',
      message: 'Message',
      eventKey: 'event-1'
    });

    expect(notificationCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          resourceType: null,
          resourceId: null
        })
      ],
      skipDuplicates: true
    });
  });

  it('propagates database errors to the caller', async () => {
    const tx = {
      notification: {
        createMany: notificationCreateMany
      }
    };

    notificationCreateMany.mockRejectedValue(new Error('Database error'));

    await expect(
      createNotifications(tx as never, {
        userIds: ['user-1'],
        type: 'TEST',
        title: 'Title',
        message: 'Message',
        eventKey: 'event-1'
      })
    ).rejects.toThrow('Database error');
  });
});

describe('getNotifications', () => {
  it('returns notifications belonging only to the requested user', async () => {
    notificationFindMany.mockResolvedValue([]);

    await getNotifications('user-1');

    expect(notificationFindMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50
    });
  });

  it('accepts a custom limit', async () => {
    notificationFindMany.mockResolvedValue([]);

    await getNotifications('user-1', 20);

    expect(notificationFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
  });

  it('does not allow a limit greater than 100', async () => {
    notificationFindMany.mockResolvedValue([]);

    await getNotifications('user-1', 500);

    expect(notificationFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });

  it('does not allow a limit lower than one', async () => {
    notificationFindMany.mockResolvedValue([]);

    await getNotifications('user-1', 0);

    expect(notificationFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 1 }));
  });
});

describe('getUnreadNotificationCount', () => {
  it('counts only unread notifications belonging to the requested user', async () => {
    notificationCount.mockResolvedValue(3);

    const result = await getUnreadNotificationCount('user-1');

    expect(result).toBe(3);
    expect(notificationCount).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        readAt: null
      }
    });
  });
});

describe('markNotificationAsRead', () => {
  it('marks an unread notification as read', async () => {
    notificationUpdateMany.mockResolvedValue({ count: 1 });

    const result = await markNotificationAsRead('notification-1', 'user-1');

    expect(result).toBe(true);
    expect(notificationUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'notification-1',
        userId: 'user-1',
        readAt: null
      },
      data: {
        readAt: expect.any(Date)
      }
    });
  });

  it('returns false when the notification does not belong to the user', async () => {
    notificationUpdateMany.mockResolvedValue({ count: 0 });

    const result = await markNotificationAsRead('notification-1', 'user-2');

    expect(result).toBe(false);
  });

  it('returns false when the notification was already read', async () => {
    notificationUpdateMany.mockResolvedValue({ count: 0 });

    const result = await markNotificationAsRead('notification-1', 'user-1');

    expect(result).toBe(false);
  });
});

describe('markAllNotificationsAsRead', () => {
  it('marks all unread notifications belonging to the requested user', async () => {
    notificationUpdateMany.mockResolvedValue({ count: 4 });

    const result = await markAllNotificationsAsRead('user-1');

    expect(result).toBe(4);
    expect(notificationUpdateMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        readAt: null
      },
      data: {
        readAt: expect.any(Date)
      }
    });
  });

  it('returns zero when there are no unread notifications', async () => {
    notificationUpdateMany.mockResolvedValue({ count: 0 });

    const result = await markAllNotificationsAsRead('user-1');

    expect(result).toBe(0);
  });
});
