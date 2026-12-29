import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { LIVE_DATA } from '../../../lib/live-data';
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
import { announceEvents } from '../../../lib/server/chat/announce';
import {
  castVote,
  closeDueProposals,
  listProposalViews
} from '../../../lib/server/services/voting';
import type { ProposalView } from '../../../lib/voting/view';
import { idSchema } from '../../../lib/schemas/id';
import { getPrisma } from '../../../lib/server/db';
import { getCurrentRuleset } from '../../../lib/server/services/current-ruleset';
import { getOpenVotePreview } from '../../../lib/server/services/vote-previews';
import {
  canManageMember,
  type CommunityRole
} from '../../../lib/server/permissions/community-permissions';
import type { Ruleset } from '../../../lib/governance/ruleset';

type CommunityMemberView = {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  role: CommunityRole;
  removable: boolean;
};

const ROLE_ORDER: Record<CommunityRole, number> = { OWNER: 0, ADMIN: 1, MEMBER: 2 };

function byRoleThenName(a: CommunityMemberView, b: CommunityMemberView): number {
  return (
    ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR')
  );
}

type PendingJoinRequests = Extract<
  Awaited<ReturnType<typeof getPendingCommunityJoinRequests>>,
  { success: true }
>['requests'];

export const load: PageServerLoad = async ({ params, locals, depends }) => {
  // Reloaded when a vote or a result arrives in the conversation.
  depends('chat:votes');
  // Join requests, invitations and members change while the page is open.
  depends(LIVE_DATA);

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
    members: CommunityMemberView[];
    conversations: Awaited<ReturnType<typeof listChatConversations>>;
  } | null = null;

  let myDrafts: Awaited<ReturnType<typeof getMyCommunityDrafts>> = [];
  let proposals: ProposalView[] = [];
  let rules: Ruleset | null = null;

  if (participation.status === 'MEMBER' && locals.user) {
    // There are no scheduled jobs: a voting whose deadline passed closes when someone looks.
    // It must never break the page, and the next visit tries again.
    try {
      announceEvents(params.id, await closeDueProposals(params.id));
    } catch (failure) {
      console.warn('[voting] could not close the votings that are due', failure);
    }

    const [members, conversations, drafts, views, ruleset] = await Promise.all([
      getCommunityMembers(params.id, locals.user.id),
      listChatConversations(locals.user.id),
      getMyCommunityDrafts(params.id, locals.user.id),
      listProposalViews(params.id, locals.user.id),
      getCurrentRuleset(getPrisma(), params.id)
    ]);

    myDrafts = drafts;
    proposals = views;
    rules = ruleset;

    if (members.success) {
      const viewerId = locals.user.id;
      const viewerRole = participation.role;

      chat = {
        userId: viewerId,
        memberNames: Object.fromEntries(
          members.members.map((member) => [member.id, member.name ?? 'Membro'])
        ),
        members: members.members
          .map((member) => ({
            id: member.id,
            name: member.name,
            avatarUrl: member.avatarUrl,
            role: member.role,
            removable: member.id !== viewerId && canManageMember(viewerRole, member.role)
          }))
          .sort(byRoleThenName),
        conversations
      };
    }
  }

  // Who is not a member sees, on a public community, the voting open now (not the chat).
  const openVote =
    chat === null && result.community.visibility === 'PUBLIC'
      ? await getOpenVotePreview(params.id)
      : null;

  return {
    community: result.community,
    chat,
    openVote,
    myDrafts,
    proposals,
    rules,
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

const VOTE_ERRORS = {
  INVALID_INPUT: [400, 'Escolha Sim ou Não. Um Não precisa de um tipo e de um comentário.'],
  PROPOSAL_NOT_FOUND: [404, 'Votação não encontrada.'],
  NOT_ELIGIBLE: [403, 'Você não estava na lista de quem podia votar quando esta votação abriu.'],
  NOT_ACTIVE_MEMBER: [403, 'Só membros da comunidade podem votar.'],
  ALREADY_VOTED: [409, 'Você já votou. O voto não pode ser trocado.'],
  CLOSED: [409, 'Esta votação já foi encerrada.']
} as const;

export const actions: Actions = {
  vote: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, `/login${returnQuery(`/communities/${params.id}`)}`);
    }

    const formData = await request.formData();
    const proposalId = String(formData.get('proposalId') ?? '');
    const choice = String(formData.get('choice') ?? '');

    if (!idSchema.safeParse(proposalId).success) {
      const [status, message] = VOTE_ERRORS.PROPOSAL_NOT_FOUND;

      return fail(status, { vote: { proposalId, message } });
    }

    // The author is the session user, never a form field.
    const input =
      choice === 'no'
        ? {
            choice,
            objection: String(formData.get('objection') ?? ''),
            comment: String(formData.get('comment') ?? '')
          }
        : { choice };

    const result = await castVote(proposalId, locals.user.id, input, params.id);

    // Whatever was written (even a result that closed the voting by the deadline) is announced.
    const written = result.success ? result.events : (result.events ?? []);
    if (written.length > 0) announceEvents(params.id, written);

    if (!result.success) {
      const [status, message] = VOTE_ERRORS[result.reason];

      return fail(status, { vote: { proposalId, message } });
    }

    return { vote: { proposalId, message: null } };
  },
  join: participate(requestCommunityJoin),
  cancelRequest: participate(cancelCommunityJoinRequest),
  acceptInvitation: answerInvitation(acceptCommunityInvitation),
  declineInvitation: answerInvitation(rejectCommunityInvitation)
};
