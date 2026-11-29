import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  if (!locals.user.name) {
    redirect(303, '/completar-perfil');
  }

  return {
    user: locals.user
  };
};
