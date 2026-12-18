import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { deleteCommunity } from '../../../lib/server/services/community-deletion';
import { disconnectCommunity } from '../../../lib/server/chat/disconnect';

export const DELETE: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const result = await deleteCommunity({
    communityId: params.id,
    actorId: locals.user.id
  });

  if (!result.success) {
    switch (result.reason) {
      // Missing community, or the caller is not an active member: reveal nothing else.
      case 'COMMUNITY_NOT_FOUND':
        return json({ error: result.reason }, { status: 404 });

      case 'FORBIDDEN':
        return json({ error: result.reason }, { status: 403 });

      // Only an active OWNER gets this answer, so a repeated request is told it is already done.
      case 'COMMUNITY_ALREADY_DELETED':
        return json({ error: result.reason }, { status: 410 });

      case 'CONFLICT':
        return json({ error: result.reason }, { status: 409 });
    }
  }

  disconnectCommunity(params.id);

  return new Response(null, { status: 204 });
};
