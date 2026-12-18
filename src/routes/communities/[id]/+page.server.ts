import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCommunityDetails } from '../../../lib/server/services/community-listing';
import { getPendingCommunityJoinRequests } from '../../../lib/server/services/community-join-request';
import { getCommunityMembers } from '../../../lib/server/services/community';

type PendingJoinRequests = Extract<
  Awaited<ReturnType<typeof getPendingCommunityJoinRequests>>,
  { success: true }
>['requests'];

export const load: PageServerLoad = async ({ params, locals }) => {
  const result = await getCommunityDetails(params.id, locals.user?.id ?? null);

  // Inexistente e privada sem permissão dão o mesmo 404, de propósito.
  if (!result.success) {
    error(404, 'Comunidade não encontrada');
  }

  const participation = result.community.participation;

  const canManageJoinRequests =
    participation.status === 'MEMBER' &&
    (participation.role === 'OWNER' || participation.role === 'ADMIN');

  let requests: PendingJoinRequests = [];

  if (canManageJoinRequests && locals.user) {
    const pendingRequests = await getPendingCommunityJoinRequests(params.id, locals.user.id);

    if (!pendingRequests.success) {
      if (pendingRequests.reason === 'COMMUNITY_NOT_FOUND') {
        error(404, 'Comunidade não encontrada');
      }

      if (pendingRequests.reason === 'FORBIDDEN') {
        error(403, 'Você não tem permissão para gerenciar solicitações.');
      }

      error(500, 'Não foi possível carregar as solicitações.');
    }

    requests = pendingRequests.requests;
  }

  // The chat is for active members only; the server checks it again on every message.
  let chat: { userId: string; memberNames: Record<string, string> } | null = null;

  if (participation.status === 'MEMBER' && locals.user) {
    const members = await getCommunityMembers(params.id, locals.user.id);

    if (members.success) {
      chat = {
        userId: locals.user.id,
        memberNames: Object.fromEntries(
          members.members.map((member) => [member.id, member.name ?? 'Membro'])
        )
      };
    }
  }

  return {
    community: result.community,
    chat,
    isAuthenticated: locals.user !== null,
    canManageJoinRequests,
    requests
  };
};
