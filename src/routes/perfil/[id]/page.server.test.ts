import { beforeEach, describe, expect, it, vi } from 'vitest';

const { userFindUnique } = vi.hoisted(() => ({
  userFindUnique: vi.fn()
}));

vi.mock('../../../lib/server/db', () => ({
  getPrisma: () => ({
    user: {
      findUnique: userFindUnique
    }
  })
}));

import { load } from './+page.server';

const authenticatedUser = {
  id: 'viewer-1',
  email: 'viewer@example.com',
  name: 'Viewer'
};

function createEvent(id: string, user: typeof authenticatedUser | null = authenticatedUser) {
  return {
    locals: { user },
    params: { id }
  } as Parameters<typeof load>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('public user profile page', () => {
  it('redirects unauthenticated users to login', async () => {
    await expect(load(createEvent('user-1', null))).rejects.toMatchObject({
      status: 303,
      location: '/login'
    });

    expect(userFindUnique).not.toHaveBeenCalled();
  });

  it('returns public profile fields for an existing user', async () => {
    userFindUnique.mockResolvedValue({
      id: 'user-1',
      name: 'Test User',
      avatarUrl: 'https://example.com/avatar.png'
    });

    await expect(load(createEvent('user-1'))).resolves.toEqual({
      user: {
        id: 'user-1',
        name: 'Test User',
        avatarUrl: 'https://example.com/avatar.png'
      }
    });

    expect(userFindUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: {
        id: true,
        name: true,
        avatarUrl: true
      }
    });
  });

  it('returns 404 when the profile does not exist', async () => {
    userFindUnique.mockResolvedValue(null);

    await expect(load(createEvent('unknown-user'))).rejects.toMatchObject({
      status: 404
    });
  });
});
