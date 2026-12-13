import { beforeEach, describe, expect, it, vi } from 'vitest';

const { markNotificationAsRead } = vi.hoisted(() => ({
  markNotificationAsRead: vi.fn()
}));

vi.mock('../../../../lib/server/services/notification', () => ({
  markNotificationAsRead
}));

import { POST } from './+server';

const authenticatedUser = {
  id: 'user-1',
  email: 'user@example.com',
  name: 'User'
};

function createEvent(user: typeof authenticatedUser | null = authenticatedUser) {
  return {
    params: { id: 'notification-1' },
    locals: { user }
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /notificacoes/[id]/read', () => {
  it('rejects unauthenticated users', async () => {
    const response = await POST(createEvent(null));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: 'UNAUTHENTICATED'
    });

    expect(markNotificationAsRead).not.toHaveBeenCalled();
  });

  it('marks the authenticated user notification as read', async () => {
    markNotificationAsRead.mockResolvedValue(true);

    const response = await POST(createEvent());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true
    });

    expect(markNotificationAsRead).toHaveBeenCalledOnce();
    expect(markNotificationAsRead).toHaveBeenCalledWith('notification-1', 'user-1');
  });

  it('returns 404 when the notification does not exist', async () => {
    markNotificationAsRead.mockResolvedValue(false);

    const response = await POST(createEvent());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: 'NOTIFICATION_NOT_FOUND'
    });

    expect(markNotificationAsRead).toHaveBeenCalledWith('notification-1', 'user-1');
  });

  it('does not expose notifications belonging to another user', async () => {
    markNotificationAsRead.mockResolvedValue(false);

    const response = await POST(createEvent());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: 'NOTIFICATION_NOT_FOUND'
    });
  });

  it('returns 404 when the notification is already read', async () => {
    markNotificationAsRead.mockResolvedValue(false);

    const response = await POST(createEvent());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: 'NOTIFICATION_NOT_FOUND'
    });
  });
});
