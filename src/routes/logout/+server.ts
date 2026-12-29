import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hashSessionToken, revokeSession } from '../../lib/server/services/auth';
import { disconnectSession } from '../../lib/server/chat/disconnect';

export const POST: RequestHandler = async ({ cookies }) => {
  const token = cookies.get('session');

  if (token) {
    await revokeSession(token);
    disconnectSession(hashSessionToken(token));
  }

  cookies.delete('session', { path: '/' });

  redirect(303, '/');
};
