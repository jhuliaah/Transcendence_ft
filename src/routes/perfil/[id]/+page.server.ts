import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPrisma } from '../../../lib/server/db';

export const load: PageServerLoad = async ({ locals, params }) => {
  if (!locals.user) {
    redirect(303, '/login');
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

  return { user };
};
