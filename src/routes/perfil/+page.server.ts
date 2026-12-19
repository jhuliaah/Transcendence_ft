import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
  acceptFriendRequest,
  listFriends,
  listReceivedRequests,
  rejectFriendRequest
} from '../../lib/server/services/friendship';

import { getEmailNotifications, setEmailNotifications } from '../../lib/server/services/profile';
import { listMyCommunities } from '../../lib/server/services/community-listing';

type ProfileCommunity = {
  id: string;
  initial: string;
  name: string;
  role: string;
};

const ROLE_LABELS = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  MEMBER: 'Membro'
} as const;

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const [myCommunities, friends, friendRequests, emailNotifications] = await Promise.all([
    listMyCommunities(locals.user.id),
    listFriends(locals.user.id),
    listReceivedRequests(locals.user.id),
    getEmailNotifications(locals.user.id)
  ]);

  const communities: ProfileCommunity[] = myCommunities.map((community) => ({
    id: community.id,
    initial: community.name.trim().charAt(0).toUpperCase() || '?',
    name: community.name,
    role: ROLE_LABELS[community.role]
  }));

  return {
    user: locals.user,
    communities,
    friends,
    friendRequests,
    emailNotifications
  };
};

type Answer = typeof acceptFriendRequest;

// Answers a request from the list on this page. The form says who asked; who answers comes
// from the session.
function answer(service: Answer) {
  return async ({ locals, request }: Parameters<Actions[string]>[0]) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const otherId = (await request.formData()).get('userId');
    if (typeof otherId !== 'string' || otherId === '') {
      return fail(400, { message: 'Pedido inválido.' });
    }

    const result = await service(locals.user.id, otherId);
    if (!result.ok) {
      return fail(409, { message: 'Este pedido não está mais disponível.' });
    }

    return { relation: result.relation };
  };
}

export const actions: Actions = {
  acceptFriend: answer(acceptFriendRequest),
  rejectFriend: answer(rejectFriendRequest),
  emailNotifications: async ({ locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const enabled = (await request.formData()).get('enabled');
    if (enabled !== 'true' && enabled !== 'false') {
      return fail(400, { settingsMessage: 'Não foi possível salvar. Tente de novo.' });
    }

    await setEmailNotifications(locals.user.id, enabled === 'true');
  }
};
