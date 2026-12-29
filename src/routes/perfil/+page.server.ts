import { fail, redirect } from '@sveltejs/kit';
import { LIVE_DATA } from '../../lib/live-data';
import type { Actions, PageServerLoad } from './$types';
import {
  acceptFriendRequest,
  listFriends,
  listReceivedRequests,
  rejectFriendRequest
} from '../../lib/server/services/friendship';
import { refreshPresenceBetween } from '../../lib/server/chat/presence';

import { getEmailNotifications, setEmailNotifications } from '../../lib/server/services/profile';
import { listMyCommunities } from '../../lib/server/services/community-listing';
import { emailNotificationsSchema, friendAnswerSchema } from '../../lib/schemas/profile';

type ProfileCommunity = {
  id: string;
  name: string;
  role: string;
};

const ROLE_LABELS = {
  OWNER: 'Você criou',
  ADMIN: 'Administrador',
  MEMBER: 'Membro'
} as const;

export const load: PageServerLoad = async ({ locals, depends }) => {
  depends(LIVE_DATA);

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

    const parsed = friendAnswerSchema.safeParse({
      userId: (await request.formData()).get('userId')
    });
    if (!parsed.success) {
      return fail(400, { message: 'Pedido inválido.' });
    }

    const result = await service(locals.user.id, parsed.data.userId);
    if (!result.ok) {
      return fail(409, { message: 'Este pedido não está mais disponível.' });
    }

    refreshPresenceBetween(locals.user.id, parsed.data.userId, result.relation === 'friends');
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

    const parsed = emailNotificationsSchema.safeParse({
      enabled: (await request.formData()).get('enabled')
    });
    if (!parsed.success) {
      return fail(400, { settingsMessage: 'Não foi possível salvar. Tente de novo.' });
    }

    await setEmailNotifications(locals.user.id, parsed.data.enabled);
  }
};
