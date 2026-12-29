import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loginSchema } from '../../lib/schemas/auth';
import { authenticateUser, createSession } from '../../lib/server/services/auth';
import { returnQuery, safeReturnPath } from '../../lib/return-path';
import { isGoogleLoginEnabled } from '../../lib/server/oauth/google';

const googleErrorMessages: Record<string, string> = {
  google_cancelled: 'O login com o Google foi cancelado.',
  google_failed: 'Não foi possível entrar com o Google. Tente de novo.',
  google_unavailable: 'O login com o Google não está disponível agora.',
  google_email_not_verified: 'O e-mail da sua conta Google não foi verificado.'
};

export const load: PageServerLoad = async ({ url }) => {
  const error = url.searchParams.get('error');

  return {
    next: returnQuery(safeReturnPath(url.searchParams.get('next'))),
    googleEnabled: isGoogleLoginEnabled(),
    oauthError: error ? (googleErrorMessages[error] ?? null) : null
  };
};

export const actions: Actions = {
  default: async ({ request, cookies, url }) => {
    const next = safeReturnPath(url.searchParams.get('next'));
    let destination = next;

    const formData = await request.formData();

    const email = formData.get('email');
    const password = formData.get('password');

    const values = {
      email: typeof email === 'string' ? email : ''
    };

    const input = {
      email: values.email,
      password: typeof password === 'string' ? password : ''
    };

    const parsed = loginSchema.safeParse(input);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        message: 'Informe um e-mail e uma senha válidos.',
        values
      });
    }

    try {
      const result = await authenticateUser(parsed.data);

      if (!result.success) {
        return fail(400, {
          success: false,
          message: 'E-mail ou senha incorretos.',
          values
        });
      }

      if (!result.user.name) destination = `/completar-perfil${returnQuery(next)}`;

      const session = await createSession(result.user.id);

      cookies.set('session', session.token, {
        path: '/',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        expires: session.expiresAt,
        maxAge: session.maxAge
      });
    } catch (error) {
      console.error('Login failed:', error);

      return fail(500, {
        success: false,
        message: 'Algo deu errado. Tente de novo.',
        values
      });
    }

    redirect(303, destination);
  }
};
