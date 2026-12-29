import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { completeProfileSchema } from '../../lib/schemas/profile';
import { completeProfile } from '../../lib/server/services/profile';
import { safeReturnPath } from '../../lib/return-path';
import { PROFILE_NAME_HINT_COOKIE } from '../../lib/server/oauth/cookies';

export const load: PageServerLoad = async ({ locals, cookies, url }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  if (locals.user.name) {
    redirect(303, safeReturnPath(url.searchParams.get('next')));
  }

  return {
    user: locals.user,
    suggestedName: cookies.get(PROFILE_NAME_HINT_COOKIE) ?? ''
  };
};

export const actions: Actions = {
  default: async ({ request, locals, cookies, url }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const formData = await request.formData();
    const name = formData.get('name');

    const values = {
      name: typeof name === 'string' ? name : ''
    };

    const parsed = completeProfileSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        values
      });
    }

    let result;

    try {
      result = await completeProfile(locals.user.id, parsed.data);
    } catch (error) {
      console.error('Profile completion failed:', error);

      return fail(500, {
        success: false,
        message: 'Ocorreu um erro inesperado. Tente novamente.',
        values
      });
    }

    if (!result.success) {
      if (result.reason === 'USER_NOT_FOUND') {
        redirect(303, '/login');
      }

      return fail(400, {
        success: false,
        message: 'Os dados enviados são inválidos.',
        values
      });
    }

    cookies.delete(PROFILE_NAME_HINT_COOKIE, { path: '/completar-perfil' });

    redirect(303, safeReturnPath(url.searchParams.get('next')));
  }
};
