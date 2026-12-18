import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { removeCommunityMember } from '../../../../../lib/server/services/community-member-removal';
import { disconnectUser } from '../../../../../lib/server/chat/disconnect';

export const DELETE: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const result = await removeCommunityMember({
    communityId: params.id,
    actorId: locals.user.id,
    targetUserId: params.userId
  });

  if (!result.success) {
    switch (result.reason) {
      // Not a member of this community, or the target is not an active member:
      // do not reveal anything else.
      case 'NOT_MEMBER':
      case 'TARGET_NOT_FOUND':
        return json({ error: result.reason }, { status: 404 });

      case 'FORBIDDEN':
      case 'TARGET_PROTECTED':
        return json({ error: result.reason }, { status: 403 });
    }
  }

  disconnectUser(params.userId, params.id);

  return new Response(null, { status: 204 });
};
