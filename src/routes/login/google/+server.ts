import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  GOOGLE_AUTHORIZATION_ORIGIN,
  createAuthorizationUrl,
  generateCodeVerifier,
  generateState,
  getGoogleConfig
} from '../../../lib/server/oauth/google';
import {
  GOOGLE_STATE_COOKIE,
  GOOGLE_VERIFIER_COOKIE,
  OAUTH_COOKIE_MAX_AGE,
  OAUTH_COOKIE_PATH,
  RETURN_PATH_COOKIE
} from '../../../lib/server/oauth/cookies';
import { safeReturnPath } from '../../../lib/return-path';

export const GET: RequestHandler = ({ url, cookies }) => {
  const config = getGoogleConfig(url.origin);

  if (!config) {
    redirect(303, '/login?error=google_unavailable');
  }

  const state = generateState();
  const codeVerifier = generateCodeVerifier();

  const cookieOptions = {
    path: OAUTH_COOKIE_PATH,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: OAUTH_COOKIE_MAX_AGE
  };

  cookies.set(GOOGLE_STATE_COOKIE, state, cookieOptions);
  cookies.set(GOOGLE_VERIFIER_COOKIE, codeVerifier, cookieOptions);
  cookies.set(RETURN_PATH_COOKIE, safeReturnPath(url.searchParams.get('next')), cookieOptions);

  redirect(302, createAuthorizationUrl(config, state, codeVerifier), {
    external: [GOOGLE_AUTHORIZATION_ORIGIN]
  });
};
