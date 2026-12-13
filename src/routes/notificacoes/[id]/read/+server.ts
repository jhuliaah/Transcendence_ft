import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { markNotificationAsRead } from '../../../../lib/server/services/notification';

export const POST: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const updated = await markNotificationAsRead(params.id, locals.user.id);

  if (!updated) {
    return json({ error: 'NOTIFICATION_NOT_FOUND' }, { status: 404 });
  }

  return json({ success: true });
};
