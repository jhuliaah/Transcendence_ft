import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listChatConversations } from '../lib/server/services/chat-overview';
import { listPublicCommunities } from '../lib/server/services/community-listing';
import { getPendingVote } from '../lib/server/services/vote-previews';

const MAX_COMMUNITIES = 9;
const MAX_QUERY_LENGTH = 100;

export const load: PageServerLoad = async ({ locals, url }) => {
  if (locals.user && !locals.user.name) {
    redirect(303, '/completar-perfil');
  }

  const query = (url.searchParams.get('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH);
  const userId = locals.user?.id ?? null;

  const [found, conversations, pendingVote] = await Promise.all([
    listPublicCommunities(userId, query),
    userId ? listChatConversations(userId) : [],
    userId ? getPendingVote(userId) : null
  ]);

  // The person's own communities already appear in their list.
  const communities = found.filter(({ participation }) => participation.status !== 'MEMBER');

  return {
    query,
    conversations,
    pendingVote,
    communities: communities.slice(0, MAX_COMMUNITIES),
    hasMore: communities.length > MAX_COMMUNITIES
  };
};
