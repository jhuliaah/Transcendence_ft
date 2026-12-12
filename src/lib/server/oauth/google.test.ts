import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GOOGLE_TOKEN_URL,
  GOOGLE_USERINFO_URL,
  GoogleOAuthError,
  createAuthorizationUrl,
  createCodeChallenge,
  fetchGoogleProfile,
  generateCodeVerifier,
  generateState,
  getGoogleConfig,
  isGoogleLoginEnabled
} from './google';

const config = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  redirectUri: 'http://localhost:5173/login/google/callback'
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getGoogleConfig', () => {
  it('is disabled without credentials', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');

    expect(getGoogleConfig('http://localhost:5173')).toBeNull();
    expect(isGoogleLoginEnabled()).toBe(false);
  });

  it('builds the redirect URI from the site origin by default', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('GOOGLE_REDIRECT_URI', '');

    expect(getGoogleConfig('http://localhost:5173')).toEqual(config);
    expect(isGoogleLoginEnabled()).toBe(true);
  });

  it('uses GOOGLE_REDIRECT_URI when it is set', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('GOOGLE_REDIRECT_URI', 'https://localhost/login/google/callback');

    expect(getGoogleConfig('http://app:3000')?.redirectUri).toBe(
      'https://localhost/login/google/callback'
    );
  });
});

describe('PKCE and state', () => {
  it('computes the S256 code challenge (RFC 7636 example)', () => {
    expect(createCodeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    );
  });

  it('generates different, URL-safe random values', () => {
    const values = [generateState(), generateState(), generateCodeVerifier()];

    expect(new Set(values).size).toBe(3);

    for (const value of values) {
      expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });
});

describe('createAuthorizationUrl', () => {
  it('points to Google with all the required parameters', () => {
    const url = createAuthorizationUrl(config, 'state-123', 'verifier-456');

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'client-id',
      redirect_uri: 'http://localhost:5173/login/google/callback',
      response_type: 'code',
      scope: 'openid email profile',
      state: 'state-123',
      code_challenge: createCodeChallenge('verifier-456'),
      code_challenge_method: 'S256',
      prompt: 'select_account'
    });
  });

  it('never sends the code verifier itself', () => {
    const url = createAuthorizationUrl(config, 'state-123', 'verifier-456');

    expect(url.toString()).not.toContain('verifier-456');
  });
});

describe('fetchGoogleProfile', () => {
  it('exchanges the code and returns the profile', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: 'access-token' }))
      .mockResolvedValueOnce(
        jsonResponse({
          sub: 'google-123',
          email: 'julia@gmail.com',
          email_verified: true,
          name: '  Júlia Almeida  '
        })
      );

    const profile = await fetchGoogleProfile(config, 'auth-code', 'verifier', fetchFn);

    expect(profile).toEqual({
      sub: 'google-123',
      email: 'julia@gmail.com',
      emailVerified: true,
      name: 'Júlia Almeida'
    });

    const [tokenUrl, tokenInit] = fetchFn.mock.calls[0];
    expect(tokenUrl).toBe(GOOGLE_TOKEN_URL);
    expect(tokenInit.method).toBe('POST');
    expect(Object.fromEntries(tokenInit.body as URLSearchParams)).toEqual({
      code: 'auth-code',
      client_id: 'client-id',
      client_secret: 'client-secret',
      redirect_uri: 'http://localhost:5173/login/google/callback',
      grant_type: 'authorization_code',
      code_verifier: 'verifier'
    });

    const [userInfoUrl, userInfoInit] = fetchFn.mock.calls[1];
    expect(userInfoUrl).toBe(GOOGLE_USERINFO_URL);
    expect(userInfoInit.headers.authorization).toBe('Bearer access-token');
  });

  it('returns a null name when Google does not send one', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: 'access-token' }))
      .mockResolvedValueOnce(
        jsonResponse({ sub: 'google-123', email: 'julia@gmail.com', email_verified: false })
      );

    const profile = await fetchGoogleProfile(config, 'auth-code', 'verifier', fetchFn);

    expect(profile.name).toBeNull();
    expect(profile.emailVerified).toBe(false);
  });

  it('fails when the code exchange is rejected', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(jsonResponse({ error: 'invalid_grant' }, 400));

    await expect(fetchGoogleProfile(config, 'bad-code', 'verifier', fetchFn)).rejects.toEqual(
      new GoogleOAuthError('TOKEN_EXCHANGE_FAILED')
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('fails when the user info request is rejected', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: 'access-token' }))
      .mockResolvedValueOnce(jsonResponse({}, 401));

    await expect(fetchGoogleProfile(config, 'auth-code', 'verifier', fetchFn)).rejects.toEqual(
      new GoogleOAuthError('USERINFO_FAILED')
    );
  });

  it('fails when Google answers with an unexpected payload', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: 'access-token' }))
      .mockResolvedValueOnce(jsonResponse({ sub: 'google-123' }));

    await expect(fetchGoogleProfile(config, 'auth-code', 'verifier', fetchFn)).rejects.toEqual(
      new GoogleOAuthError('INVALID_RESPONSE')
    );
  });
});
