import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCommunityDetails } from '../../../lib/server/services/community-listing';

export const load: PageServerLoad = async ({ params, locals }) => {
  const result = await getCommunityDetails(params.id, locals.user?.id ?? null);

  // Inexistente e privada sem permissão dão o mesmo 404, de propósito.
  if (!result.success) {
    error(404, 'Comunidade não encontrada');
  }

  return {
    community: result.community,
    isAuthenticated: locals.user !== null
  };
};
