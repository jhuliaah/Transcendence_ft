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
  PROFILE_NAME_HINT_COOKIE,
  RETURN_PATH_COOKIE
} from '../../../../lib/server/oauth/cookies';
import { returnQuery, safeReturnPath } from '../../../../lib/return-path';

export const GET: RequestHandler = async ({ url, cookies }) => {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const storedState = cookies.get(GOOGLE_STATE_COOKIE);
  const codeVerifier = cookies.get(GOOGLE_VERIFIER_COOKIE);

  const next = safeReturnPath(cookies.get(RETURN_PATH_COOKIE));
  // A failed attempt goes back to the sign-in page without losing the way.
  const retry = returnQuery(next).replace('?', '&');

  cookies.delete(GOOGLE_STATE_COOKIE, { path: OAUTH_COOKIE_PATH });
  cookies.delete(GOOGLE_VERIFIER_COOKIE, { path: OAUTH_COOKIE_PATH });
  cookies.delete(RETURN_PATH_COOKIE, { path: OAUTH_COOKIE_PATH });

  if (url.searchParams.get('error')) {
    redirect(303, `/login?error=google_cancelled${retry}`);
  }

  if (!code || !state || !storedState || !codeVerifier || state !== storedState) {
    redirect(303, `/login?error=google_failed${retry}`);
  }

  const config = getGoogleConfig(url.origin);

  if (!config) {
    redirect(303, `/login?error=google_unavailable${retry}`);
  }

  let destination = next;

  try {
    const profile = await fetchGoogleProfile(config, code, codeVerifier);
    const result = await signInWithGoogle(profile);

    if (!result.success) {
      destination = `/login?error=google_email_not_verified${retry}`;
    } else {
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
    destination = `/login?error=google_failed${retry}`;
  }

  redirect(303, destination);
};
