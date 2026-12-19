import { expect, it } from 'vitest';
import { GET } from './+server';

function open(user: App.Locals['user']) {
  return () => GET({ locals: { user } } as Parameters<typeof GET>[0]);
}

it('sends a signed-in user to the home page and anyone else to login', () => {
  const user = { id: 'user-1', email: 'test@example.com', name: 'Test User' };

  expect(open(user)).toThrow(expect.objectContaining({ status: 303, location: '/' }));
  expect(open(null)).toThrow(expect.objectContaining({ status: 303, location: '/login' }));
});
