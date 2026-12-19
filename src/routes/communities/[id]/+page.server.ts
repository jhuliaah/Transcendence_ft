import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getCommunityDetails } from '../../../lib/server/services/community-listing';
import {
  cancelCommunityJoinRequest,
  getPendingCommunityJoinRequests,
  requestCommunityJoin
} from '../../../lib/server/services/community-join-request';
import {
  acceptCommunityInvitation,
  getPendingInvitationId,
  rejectCommunityInvitation
} from '../../../lib/server/services/community-invitation';
import { returnQuery } from '../../../lib/return-path';
import { getCommunityMembers } from '../../../lib/server/services/community';
import { listChatConversations } from '../../../lib/server/services/chat-overview';
import { getMyCommunityDrafts } from '../../../lib/server/services/project';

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
  let chat: {
    userId: string;
    memberNames: Record<string, string>;
    conversations: Awaited<ReturnType<typeof listChatConversations>>;
  } | null = null;

  let myDrafts: Awaited<ReturnType<typeof getMyCommunityDrafts>> = [];

  if (participation.status === 'MEMBER' && locals.user) {
    const [members, conversations, drafts] = await Promise.all([
      getCommunityMembers(params.id, locals.user.id),
      listChatConversations(locals.user.id),
      getMyCommunityDrafts(params.id, locals.user.id)
    ]);

    myDrafts = drafts;

    if (members.success) {
      chat = {
        userId: locals.user.id,
        memberNames: Object.fromEntries(
          members.members.map((member) => [member.id, member.name ?? 'Membro'])
        ),
        conversations
      };
    }
  }

  return {
    community: result.community,
    chat,
    myDrafts,
    isAuthenticated: locals.user !== null,
    canManageJoinRequests,
    requests
  };
};

type ServiceResult = { success: true } | { success: false; reason: string };

// Every action answers the same way: the page loads again and shows the new participation.
function participate(run: (communityId: string, userId: string) => Promise<ServiceResult>) {
  return async ({ params, locals }: RequestEvent<{ id: string }>) => {
    if (!locals.user) {
      redirect(303, `/login${returnQuery(`/communities/${params.id}`)}`);
    }

    const result = await run(params.id, locals.user.id);

    if (result.success) return;

    if (result.reason === 'COMMUNITY_NOT_FOUND') {
      error(404, 'Comunidade não encontrada');
    }

    // Someone else answered first, or the button was pressed twice.
    return fail(409, { message: 'A sua situação nesta comunidade mudou. Confira abaixo.' });
  };
}

function answerInvitation(
  answer: (invitationId: string, userId: string) => Promise<ServiceResult>
) {
  return participate(async (communityId, userId) => {
    const invitationId = await getPendingInvitationId(communityId, userId);

    return invitationId
      ? answer(invitationId, userId)
      : { success: false, reason: 'INVITATION_NOT_FOUND' };
  });
}

export const actions: Actions = {
  join: participate(requestCommunityJoin),
  cancelRequest: participate(cancelCommunityJoinRequest),
  acceptInvitation: answerInvitation(acceptCommunityInvitation),
  declineInvitation: answerInvitation(rejectCommunityInvitation)
};
