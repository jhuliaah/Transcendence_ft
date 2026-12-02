import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

export const GOOGLE_AUTHORIZATION_ORIGIN = 'https://accounts.google.com';
export const GOOGLE_AUTHORIZATION_URL = `${GOOGLE_AUTHORIZATION_ORIGIN}/o/oauth2/v2/auth`;
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export const GOOGLE_CALLBACK_PATH = '/login/google/callback';

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type GoogleProfile = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
};

export class GoogleOAuthError extends Error {
  constructor(
    public readonly code: 'TOKEN_EXCHANGE_FAILED' | 'USERINFO_FAILED' | 'INVALID_RESPONSE'
  ) {
    super(`Google OAuth error: ${code}`);
    this.name = 'GoogleOAuthError';
  }
}

const tokenResponseSchema = z.object({
  access_token: z.string().min(1)
});

const userInfoSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email(),
  email_verified: z.boolean(),
  name: z.string().optional()
});

/**
 * Lê as credenciais do ambiente. Sem GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET
 * o login com Google fica desativado (o botão não aparece).
 */
export function getGoogleConfig(origin: string): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    // Atrás do Nginx a origem vista pelo app não é a pública, por isso a URL pode ser fixada.
    redirectUri: process.env.GOOGLE_REDIRECT_URI || `${origin}${GOOGLE_CALLBACK_PATH}`
  };
}

export function isGoogleLoginEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Valor aleatório que liga a ida ao Google com a volta (proteção contra CSRF). */
export function generateState(): string {
  return randomBytes(32).toString('base64url');
}

/** Segredo do PKCE: só o nosso servidor conhece, o Google recebe apenas o hash. */
export function generateCodeVerifier(): string {
  return randomBytes(32).toString('base64url');
}

export function createCodeChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier).digest('base64url');
}

export function createAuthorizationUrl(
  config: GoogleConfig,
  state: string,
  codeVerifier: string
): URL {
  const url = new URL(GOOGLE_AUTHORIZATION_URL);

  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', createCodeChallenge(codeVerifier));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');

  return url;
}

/**
 * Troca o código recebido do Google por um access token e busca os dados da pessoa.
 */
export async function fetchGoogleProfile(
  config: GoogleConfig,
  code: string,
  codeVerifier: string,
  fetchFn: typeof fetch = fetch
): Promise<GoogleProfile> {
  const tokenResponse = await fetchFn(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json'
    },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier
    })
  });

  if (!tokenResponse.ok) {
    throw new GoogleOAuthError('TOKEN_EXCHANGE_FAILED');
  }

  const token = tokenResponseSchema.safeParse(await tokenResponse.json());

  if (!token.success) {
    throw new GoogleOAuthError('INVALID_RESPONSE');
  }

  const userInfoResponse = await fetchFn(GOOGLE_USERINFO_URL, {
    headers: {
      authorization: `Bearer ${token.data.access_token}`,
      accept: 'application/json'
    }
  });

  if (!userInfoResponse.ok) {
    throw new GoogleOAuthError('USERINFO_FAILED');
  }

  const userInfo = userInfoSchema.safeParse(await userInfoResponse.json());

  if (!userInfo.success) {
    throw new GoogleOAuthError('INVALID_RESPONSE');
  }

  const name = userInfo.data.name?.trim().slice(0, 100);

  return {
    sub: userInfo.data.sub,
    email: userInfo.data.email,
    emailVerified: userInfo.data.email_verified,
    name: name ? name : null
  };
}
