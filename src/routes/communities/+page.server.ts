import type { PageServerLoad } from './$types';
import { listPublicCommunities } from '../../lib/server/services/community-listing';

// Página pública: visitantes sem login também veem a lista.
export const load: PageServerLoad = async ({ locals }) => {
  const communities = await listPublicCommunities(locals.user?.id ?? null);

  return {
    communities,
    isAuthenticated: locals.user !== null
  };
};
