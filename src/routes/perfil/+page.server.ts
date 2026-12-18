import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
  acceptFriendRequest,
  listFriends,
  listReceivedRequests,
  rejectFriendRequest
} from '../../lib/server/services/friendship';

type ProfileCommunity = {
  initial: string;
  name: string;
  role: string | null;
};

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const communities: ProfileCommunity[] = [];

  const [friends, friendRequests] = await Promise.all([
    listFriends(locals.user.id),
    listReceivedRequests(locals.user.id)
  ]);

  return {
    user: locals.user,
    communities,
    friends,
    friendRequests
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
  rejectFriend: answer(rejectFriendRequest)
};
