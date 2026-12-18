import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { validateSession } from './lib/server/services/auth';

export const handle: Handle = async ({ event, resolve }) => {
  const sessionToken = event.cookies.get('session');

  event.locals.user = null;

  if (sessionToken) {
    try {
      const session = await validateSession(sessionToken);

      if (session) {
        event.locals.user = session.user;
      } else {
        event.cookies.delete('session', { path: '/' });
      }
    } catch (error) {
      console.error('Session validation failed:', error);
    }
  }

  return resolve(event);
};

// Leaves attachChatServer on globalThis for server.js, which runs outside this bundle.
// Imported lazily so the `ws` library is only loaded on the server that needs it.
export const init: ServerInit = async () => {
  const { registerChatAttach } = await import('./lib/server/chat/attach');
  registerChatAttach();
};
