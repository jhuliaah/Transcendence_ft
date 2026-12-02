import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { fetchGoogleProfile, getGoogleConfig } from '../../../../lib/server/oauth/google';
import { createSession } from '../../../../lib/server/services/auth';
import { signInWithGoogle } from '../../../../lib/server/services/oauth';
import {
  GOOGLE_STATE_COOKIE,
  GOOGLE_VERIFIER_COOKIE,
  OAUTH_COOKIE_MAX_AGE,
  OAUTH_COOKIE_PATH,
  PROFILE_NAME_HINT_COOKIE
} from '../../../../lib/server/oauth/cookies';

export const GET: RequestHandler = async ({ url, cookies }) => {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const storedState = cookies.get(GOOGLE_STATE_COOKIE);
  const codeVerifier = cookies.get(GOOGLE_VERIFIER_COOKIE);

  // Os cookies temporários servem para uma única tentativa.
  cookies.delete(GOOGLE_STATE_COOKIE, { path: OAUTH_COOKIE_PATH });
  cookies.delete(GOOGLE_VERIFIER_COOKIE, { path: OAUTH_COOKIE_PATH });

  // A pessoa cancelou na tela do Google.
  if (url.searchParams.get('error')) {
    redirect(303, '/login?error=google_cancelled');
  }

  // O state precisa ser o mesmo que guardamos antes de ir ao Google (proteção contra CSRF).
  if (!code || !state || !storedState || !codeVerifier || state !== storedState) {
    redirect(303, '/login?error=google_failed');
  }

  const config = getGoogleConfig(url.origin);

  if (!config) {
    redirect(303, '/login?error=google_unavailable');
  }

  let destination = '/dashboard';

  try {
    const profile = await fetchGoogleProfile(config, code, codeVerifier);
    const result = await signInWithGoogle(profile);

    if (!result.success) {
      destination = '/login?error=google_email_not_verified';
    } else {
      const session = await createSession(result.user.id);

      cookies.set('session', session.token, {
        path: '/',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        expires: session.expiresAt,
        maxAge: session.maxAge
      });

      // Sugestão para pré-preencher a tela "Quase lá" com o nome do Google.
      if (!result.user.name && profile.name) {
        cookies.set(PROFILE_NAME_HINT_COOKIE, profile.name, {
          path: '/completar-perfil',
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: OAUTH_COOKIE_MAX_AGE
        });
      }
    }
  } catch (error) {
    console.error('Google sign-in failed:', error);
    destination = '/login?error=google_failed';
  }

  redirect(303, destination);
};
