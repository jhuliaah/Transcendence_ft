import { beforeEach, describe, expect, it, vi } from 'vitest';

const { userFindUnique, friendship } = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  friendship: {
    getRelation: vi.fn(),
    sendFriendRequest: vi.fn(),
    acceptFriendRequest: vi.fn(),
    rejectFriendRequest: vi.fn(),
    cancelFriendRequest: vi.fn(),
    removeFriend: vi.fn()
  }
}));

vi.mock('../../../lib/server/services/friendship', () => friendship);

vi.mock('../../../lib/server/db', () => ({
  getPrisma: () => ({
    user: {
      findUnique: userFindUnique
    }
  })
}));

import { actions, load } from './+page.server';

const authenticatedUser = {
  id: 'viewer-1',
  email: 'viewer@example.com',
  name: 'Viewer'
};

function createEvent(id: string, user: typeof authenticatedUser | null = authenticatedUser) {
  return {
    locals: { user },
    params: { id },
    depends: vi.fn()
  } as unknown as Parameters<typeof load>[0];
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

  it('returns public profile fields and the friendship situation', async () => {
    friendship.getRelation.mockResolvedValue('received');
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
      },
      isSelf: false,
      relation: 'received'
    });

    expect(friendship.getRelation).toHaveBeenCalledWith('viewer-1', 'user-1');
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

  it('marks the own profile and does not look up a friendship', async () => {
    userFindUnique.mockResolvedValue({ id: 'viewer-1', name: 'Viewer', avatarUrl: null });

    await expect(load(createEvent('viewer-1'))).resolves.toMatchObject({
      isSelf: true,
      relation: 'none'
    });
    expect(friendship.getRelation).not.toHaveBeenCalled();
  });
});

describe('friendship actions', () => {
  function actionEvent(user: typeof authenticatedUser | null = authenticatedUser) {
    return { locals: { user }, params: { id: 'user-1' } } as Parameters<typeof actions.request>[0];
  }

  it.each([
    ['request', 'sendFriendRequest', 'sent'],
    ['accept', 'acceptFriendRequest', 'friends'],
    ['reject', 'rejectFriendRequest', 'none'],
    ['cancel', 'cancelFriendRequest', 'none'],
    ['remove', 'removeFriend', 'none']
  ] as const)('%s calls %s with the session user', async (name, service, relation) => {
    friendship[service].mockResolvedValue({ ok: true, relation });

    await expect(actions[name](actionEvent())).resolves.toEqual({ relation });
    expect(friendship[service]).toHaveBeenCalledWith('viewer-1', 'user-1');
  });

  it('turns a refused action into a 409 with a message', async () => {
    friendship.sendFriendRequest.mockResolvedValue({ ok: false, error: 'already_received' });

    await expect(actions.request(actionEvent())).resolves.toMatchObject({
      status: 409,
      data: { message: 'Esta pessoa já pediu sua amizade. Você pode aceitar o pedido.' }
    });
  });

  it('answers 404 when the other person no longer exists', async () => {
    friendship.sendFriendRequest.mockResolvedValue({ ok: false, error: 'user_not_found' });

    await expect(actions.request(actionEvent())).resolves.toMatchObject({ status: 404 });
  });

  it('redirects to login without a session', async () => {
    await expect(actions.accept(actionEvent(null))).rejects.toMatchObject({
      status: 303,
      location: '/login'
    });
    expect(friendship.acceptFriendRequest).not.toHaveBeenCalled();
  });
});
