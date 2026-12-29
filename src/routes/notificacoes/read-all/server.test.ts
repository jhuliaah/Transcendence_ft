import { beforeEach, describe, expect, it, vi } from 'vitest';

const { markAllNotificationsAsRead } = vi.hoisted(() => ({
  markAllNotificationsAsRead: vi.fn()
}));

vi.mock('../../../lib/server/services/notification', () => ({
  markAllNotificationsAsRead
}));

import { POST } from './+server';

const authenticatedUser = {
  id: 'user-1',
  email: 'user@example.com',
  name: 'User'
};

function createEvent(user: typeof authenticatedUser | null = authenticatedUser) {
  return {
    locals: { user }
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /notificacoes/read-all', () => {
  it('rejects unauthenticated users', async () => {
    const response = await POST(createEvent(null));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: 'UNAUTHENTICATED'
    });

    expect(markAllNotificationsAsRead).not.toHaveBeenCalled();
  });

  it('marks all unread notifications belonging to the authenticated user', async () => {
    markAllNotificationsAsRead.mockResolvedValue(3);

    const response = await POST(createEvent());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      updatedCount: 3
    });

    expect(markAllNotificationsAsRead).toHaveBeenCalledOnce();
    expect(markAllNotificationsAsRead).toHaveBeenCalledWith('user-1');
  });

  it('returns zero when there are no unread notifications', async () => {
    markAllNotificationsAsRead.mockResolvedValue(0);

    const response = await POST(createEvent());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      updatedCount: 0
    });

    expect(markAllNotificationsAsRead).toHaveBeenCalledWith('user-1');
  });
});
