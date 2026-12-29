import { LIVE_DATA } from '../lib/live-data';
import type { LayoutServerLoad } from './$types';
import { getUnreadNotificationCount } from '../lib/server/services/notification';

export const load: LayoutServerLoad = async ({ locals, depends }) => {
  depends(LIVE_DATA);

  const unreadNotificationCount = locals.user
    ? await getUnreadNotificationCount(locals.user.id)
    : 0;

  return {
    user: locals.user,
    unreadNotificationCount
  };
};
