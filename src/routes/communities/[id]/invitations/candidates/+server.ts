import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { invitationCandidatesQuerySchema } from '../../../../../lib/schemas/community';
import { listInvitationCandidates } from '../../../../../lib/server/services/community-invitation-candidates';

export const GET: RequestHandler = async ({ params, url, locals }) => {
  if (!locals.user) {
    return json({ error: 'UNAUTHENTICATED' }, { status: 401 });
  }

  const parsed = invitationCandidatesQuerySchema.safeParse(url.searchParams.get('q') ?? '');

  if (!parsed.success) {
    return json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const result = await listInvitationCandidates(params.id, locals.user.id, parsed.data);

  if (!result.success) {
    return json({ error: result.reason }, { status: result.reason === 'FORBIDDEN' ? 403 : 404 });
  }

  return json({ source: result.source, people: result.people });
};
