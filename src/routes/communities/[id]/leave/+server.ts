import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { leaveCommunity } from '../../../../lib/server/services/community-leave';
import { disconnectUser } from '../../../../lib/server/chat/disconnect';

export const POST: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const result = await leaveCommunity(params.id, locals.user.id);

  if (!result.success) {
    switch (result.reason) {
      case 'COMMUNITY_NOT_FOUND':
      case 'MEMBERSHIP_NOT_FOUND':
        return json({ error: result.reason }, { status: 404 });

      case 'MEMBERSHIP_NOT_ACTIVE':
      case 'LAST_OWNER':
      case 'CONFLICT':
        return json({ error: result.reason }, { status: 409 });
    }
  }

  disconnectUser(locals.user.id, params.id);

  return new Response(null, { status: 204 });
};
