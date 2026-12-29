import { expect, it, vi } from 'vitest';

const friends = [{ id: 'friend-1', name: 'Bia', avatarUrl: null, since: new Date() }];
const friendRequests = [{ id: 'asker-1', name: 'Caio', avatarUrl: null, since: new Date() }];

const { acceptFriendRequest, rejectFriendRequest, setEmailNotifications } = vi.hoisted(() => ({
  setEmailNotifications: vi.fn(),
  acceptFriendRequest: vi.fn(),
  rejectFriendRequest: vi.fn()
}));

vi.mock('../../lib/server/services/community-listing', () => ({
  listMyCommunities: vi.fn(async () => [
    { id: 'community-1', name: 'horta comunitária', role: 'OWNER' },
    { id: 'community-2', name: 'Biblioteca', role: 'MEMBER' }
  ])
}));

vi.mock('../../lib/server/services/friendship', () => ({
  listFriends: vi.fn(async () => friends),
  listReceivedRequests: vi.fn(async () => friendRequests),
  acceptFriendRequest,
  rejectFriendRequest
}));

vi.mock('../../lib/server/services/profile', () => ({
  getEmailNotifications: vi.fn(async () => true),
  setEmailNotifications
}));

import { actions, load } from './+page.server';

function createEvent(user: App.Locals['user']) {
  return {
    locals: { user },
    depends: vi.fn()
  } as unknown as Parameters<typeof load>[0];
}

it('redirects unauthenticated users to login', async () => {
  await expect(load(createEvent(null))).rejects.toMatchObject({
    status: 303,
    location: '/login'
  });
});

it('returns the user, their communities, friends and friend requests', async () => {
  const user = {
    id: 'user-1',
    email: 'test@example.com',
    name: 'Test User'
  };

  await expect(load(createEvent(user))).resolves.toEqual({
    user,
    communities: [
      { id: 'community-1', name: 'horta comunitária', role: 'Você criou' },
      { id: 'community-2', name: 'Biblioteca', role: 'Membro' }
    ],
    friends,
    friendRequests,
    emailNotifications: true
  });
});

function actionEvent(userId: string | null, user: App.Locals['user'] = sessionUser) {
  const body = new FormData();
  if (userId !== null) body.set('userId', userId);

  return {
    locals: { user },
    request: new Request('http://localhost/perfil', { method: 'POST', body })
  } as Parameters<typeof actions.acceptFriend>[0];
}

const ASKER_ID = 'cmasker0000000000000001';
const sessionUser = { id: 'user-1', email: 'test@example.com', name: 'Test User' };

it('accepts a request as the session user, for the person named in the form', async () => {
  acceptFriendRequest.mockResolvedValue({ ok: true, relation: 'friends' });

  await expect(actions.acceptFriend(actionEvent(ASKER_ID))).resolves.toEqual({
    relation: 'friends'
  });
  expect(acceptFriendRequest).toHaveBeenCalledWith('user-1', ASKER_ID);
});

it('rejects a request and reports one that is no longer there', async () => {
  rejectFriendRequest.mockResolvedValue({ ok: false, error: 'not_allowed' });

  await expect(actions.rejectFriend(actionEvent(ASKER_ID))).resolves.toMatchObject({
    status: 409,
    data: { message: 'Este pedido não está mais disponível.' }
  });
});

it('refuses an answer without the other person', async () => {
  await expect(actions.acceptFriend(actionEvent(null))).resolves.toMatchObject({ status: 400 });
  expect(acceptFriendRequest).not.toHaveBeenCalled();
});

it('refuses an answer for a user id that is not an id', async () => {
  for (const userId of ['', '   ', 'asker-1', 'ASKERID00000000000000001', 'a'.repeat(19)]) {
    await expect(actions.acceptFriend(actionEvent(userId))).resolves.toMatchObject({ status: 400 });
  }
  expect(acceptFriendRequest).not.toHaveBeenCalled();
});

it('saves the email preference of the session user and refuses anything else', async () => {
  const event = (enabled: string) => {
    const body = new FormData();
    body.set('enabled', enabled);

    return {
      locals: { user: sessionUser },
      request: new Request('http://localhost/perfil', { method: 'POST', body })
    } as Parameters<typeof actions.emailNotifications>[0];
  };

  await actions.emailNotifications(event('false'));
  expect(setEmailNotifications).toHaveBeenCalledWith('user-1', false);

  await expect(actions.emailNotifications(event('maybe'))).resolves.toMatchObject({ status: 400 });
  expect(setEmailNotifications).toHaveBeenCalledTimes(1);
});
