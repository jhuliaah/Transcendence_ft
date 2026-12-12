import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { approveCommunityJoinRequest } from '../../../../../../lib/server/services/community-join-request';

export const POST: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const result = await approveCommunityJoinRequest(params.id, params.requestId, locals.user.id);

  if (!result.success) {
    switch (result.reason) {
      case 'COMMUNITY_NOT_FOUND':
      case 'REQUEST_NOT_FOUND':
        return json({ error: result.reason }, { status: 404 });

      case 'FORBIDDEN':
        return json({ error: result.reason }, { status: 403 });

      case 'REQUEST_NOT_PENDING':
        return json({ error: result.reason }, { status: 409 });
    }
  }

  return new Response(null, { status: 204 });
};
