import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { completeProfileSchema } from '../../../lib/schemas/profile';
import { completeProfile } from '../../../lib/server/services/profile';

const SIGN_IN = '/login?next=%2Fperfil%2Feditar';

export const load: PageServerLoad = ({ locals }) => {
  if (!locals.user) {
    redirect(303, SIGN_IN);
  }

  return { user: locals.user };
};

export const actions: Actions = {
  // Who is edited always comes from the session, never from the form.
  default: async ({ locals, request }) => {
    if (!locals.user) {
      redirect(303, SIGN_IN);
    }

    const field = (await request.formData()).get('name');
    const name = typeof field === 'string' ? field : '';
    const parsed = completeProfileSchema.safeParse({ name });

    if (!parsed.success) {
      return fail(400, { name, error: parsed.error.issues[0].message });
    }

    const result = await completeProfile(locals.user.id, parsed.data);

    if (!result.success) {
      return fail(409, { name, error: 'Não foi possível salvar. Tente de novo.' });
    }

    redirect(303, '/perfil');
  }
};
