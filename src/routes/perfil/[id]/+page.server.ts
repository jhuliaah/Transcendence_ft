import { error, fail, redirect } from '@sveltejs/kit';
import { LIVE_DATA } from '../../../lib/live-data';
import type { Actions, PageServerLoad } from './$types';
import { getPrisma } from '../../../lib/server/db';
import { ARENIUM_USER_ID } from '../../../lib/server/system-user';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  getRelation,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
  type FriendshipError,
  type FriendshipResult
} from '../../../lib/server/services/friendship';
import { refreshPresenceBetween } from '../../../lib/server/chat/presence';

export const load: PageServerLoad = async ({ locals, params, depends }) => {
  depends(LIVE_DATA);

  if (!locals.user) {
    redirect(303, '/login');
  }

  // The system user has no profile page.
  if (params.id === ARENIUM_USER_ID) {
    error(404, 'Perfil não encontrado');
  }

  const user = await getPrisma().user.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      avatarUrl: true
    }
  });

  if (!user) {
    error(404, 'Perfil não encontrado');
  }

  const isSelf = user.id === locals.user.id;

  return {
    user,
    isSelf,
    relation: isSelf ? 'none' : await getRelation(locals.user.id, user.id)
  };
};

const ERROR_MESSAGES: Record<FriendshipError, string> = {
  self: 'Você não pode adicionar a si mesmo.',
  user_not_found: 'Esta pessoa não existe mais.',
  already_exists: 'Já existe um pedido de amizade entre vocês.',
  already_received: 'Esta pessoa já pediu sua amizade. Você pode aceitar o pedido.',
  not_allowed: 'Esta ação não está mais disponível. A página foi atualizada.'
};

type Service = (userId: string, otherId: string) => Promise<FriendshipResult>;

// The person acting always comes from the session, never from the form.
function action(service: Service) {
  return async ({ locals, params }: Parameters<Actions[string]>[0]) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const result = await service(locals.user.id, params.id ?? '');

    if (!result.ok) {
      const status = result.error === 'user_not_found' ? 404 : 409;
      return fail(status, { message: ERROR_MESSAGES[result.error] });
    }

    refreshPresenceBetween(locals.user.id, params.id ?? '', result.relation === 'friends');
    return { relation: result.relation };
  };
}

export const actions: Actions = {
  request: action(sendFriendRequest),
  accept: action(acceptFriendRequest),
  reject: action(rejectFriendRequest),
  cancel: action(cancelFriendRequest),
  remove: action(removeFriend)
};
