import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

import { listCommunityEventLog } from '../../../../lib/server/services/community-event-log';

export const load: PageServerLoad = async ({ params, locals, url }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const log = await listCommunityEventLog(
    params.id,
    locals.user.id,
    Number(url.searchParams.get('page') ?? '1')
  );

  if (!log) {
    error(404, 'Comunidade não encontrada');
  }

  return log;
};
