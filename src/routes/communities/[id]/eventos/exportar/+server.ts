import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

import { exportCommunityEventLog } from '../../../../../lib/server/services/community-event-log';

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const data = await exportCommunityEventLog(params.id, locals.user.id);

  if (!data) {
    error(404, 'Comunidade não encontrada');
  }

  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="arenium-eventos-${params.id}.json"`,
      'cache-control': 'private, no-store'
    }
  });
};
