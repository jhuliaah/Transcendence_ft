import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { getPendingCommunityJoinRequests } from '../../../../lib/server/services/community-join-request';

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const result = await getPendingCommunityJoinRequests(params.id, locals.user.id);

  if (!result.success) {
    switch (result.reason) {
      case 'COMMUNITY_NOT_FOUND':
        return json({ error: result.reason }, { status: 404 });

      case 'FORBIDDEN':
        return json({ error: result.reason }, { status: 403 });
    }
  }

  return json({ requests: result.requests });
};
