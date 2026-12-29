import type { PageServerLoad } from './$types';
import { searchPublicCommunities } from '../../lib/server/services/community-listing';
import { readCommunitySearch } from '../../lib/schemas/community-search';

// Página pública: visitantes sem login também veem a lista.
export const load: PageServerLoad = async ({ locals, url }) => {
  const search = readCommunitySearch(url.searchParams);
  const result = await searchPublicCommunities(locals.user?.id ?? null, search);

  return {
    ...result,
    search: { ...search, page: result.page },
    isAuthenticated: locals.user !== null
  };
};
