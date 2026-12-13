import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { markAllNotificationsAsRead } from '../../../lib/server/services/notification';

export const POST: RequestHandler = async ({ locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const updatedCount = await markAllNotificationsAsRead(locals.user.id);

  return json({
    success: true,
    updatedCount
  });
};
