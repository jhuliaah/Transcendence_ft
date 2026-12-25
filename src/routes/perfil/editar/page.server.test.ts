import { beforeEach, expect, it, vi } from 'vitest';

const { completeProfile } = vi.hoisted(() => ({ completeProfile: vi.fn() }));

vi.mock('../../../lib/server/services/profile', () => ({ completeProfile }));
vi.mock('../../../lib/server/services/avatar', () => ({
  saveAvatar: vi.fn(),
  removeAvatar: vi.fn()
}));

import { actions, load } from './+page.server';

const user = { id: 'user-1', email: 'ana@example.com', name: 'Ana' };

function event(name: string, currentUser: App.Locals['user'] = user) {
  const body = new FormData();
  body.set('name', name);
  body.set('userId', 'someone-else');

  return {
    locals: { user: currentUser },
    request: new Request('http://localhost/perfil/editar', { method: 'POST', body })
  } as Parameters<typeof actions.save>[0];
}

beforeEach(() => vi.clearAllMocks());

it('is closed to visitors', async () => {
  const signIn = { status: 303, location: '/login?next=%2Fperfil%2Feditar' };

  expect(() => load({ locals: { user: null } } as Parameters<typeof load>[0])).toThrow(
    expect.objectContaining(signIn)
  );
  await expect(actions.save(event('Ana', null))).rejects.toMatchObject(signIn);
  expect(completeProfile).not.toHaveBeenCalled();
});

it('saves the trimmed name of the session user and goes back to the profile', async () => {
  completeProfile.mockResolvedValue({ success: true, user });

  await expect(actions.save(event('  Ana Maria  '))).rejects.toMatchObject({
    status: 303,
    location: '/perfil'
  });
  expect(completeProfile).toHaveBeenCalledWith('user-1', { name: 'Ana Maria' });
});

it.each(['   ', 'a'.repeat(101)])(
  'refuses an invalid name and keeps what was typed',
  async (name) => {
    await expect(actions.save(event(name))).resolves.toMatchObject({
      status: 400,
      data: { name }
    });
    expect(completeProfile).not.toHaveBeenCalled();
  }
);
