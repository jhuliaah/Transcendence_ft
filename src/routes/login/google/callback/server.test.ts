import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchGoogleProfile, signInWithGoogle, createSession } = vi.hoisted(() => ({
  fetchGoogleProfile: vi.fn(),
  signInWithGoogle: vi.fn(),
  createSession: vi.fn()
}));

vi.mock('../../../../lib/server/oauth/google', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../lib/server/oauth/google')>()),
  fetchGoogleProfile
}));

vi.mock('../../../../lib/server/services/oauth', () => ({ signInWithGoogle }));
vi.mock('../../../../lib/server/services/auth', () => ({ createSession }));

import { GET } from './+server';

const googleProfile = {
  sub: 'google-123',
  email: 'julia@gmail.com',
  emailVerified: true,
  name: 'Júlia Almeida'
};

function createCookies(values: Record<string, string> = {}) {
  return {
    get: vi.fn((name: string) => values[name]),
    set: vi.fn(),
    delete: vi.fn()
  };
}

const validCookies = {
  google_oauth_state: 'state-123',
  google_code_verifier: 'verifier-456'
};

function createEvent(query: string, cookies = createCookies(validCookies)) {
  return {
    url: new URL(`http://localhost:5173/login/google/callback?${query}`),
    cookies
  } as unknown as Parameters<typeof GET>[0];
}

async function expectRedirect(event: Parameters<typeof GET>[0], location: string) {
  await expect(GET(event)).rejects.toMatchObject({ status: 303, location });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('GOOGLE_REDIRECT_URI', '');
  createSession.mockResolvedValue({
    token: 'session-token',
    expiresAt: new Date(Date.now() + 60_000),
    maxAge: 604800
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /login/google/callback', () => {
  it('always clears the temporary OAuth cookies', async () => {
    const cookies = createCookies(validCookies);

    await expectRedirect(
      createEvent('error=access_denied', cookies),
      '/login?error=google_cancelled'
    );

    expect(cookies.delete).toHaveBeenCalledWith('google_oauth_state', { path: '/login/google' });
    expect(cookies.delete).toHaveBeenCalledWith('google_code_verifier', { path: '/login/google' });
  });

  it('rejects a state that does not match the cookie', async () => {
    await expectRedirect(createEvent('code=abc&state=forged'), '/login?error=google_failed');

    expect(fetchGoogleProfile).not.toHaveBeenCalled();
  });

  it('rejects a callback without the state cookie', async () => {
    await expectRedirect(
      createEvent('code=abc&state=state-123', createCookies()),
      '/login?error=google_failed'
    );

    expect(fetchGoogleProfile).not.toHaveBeenCalled();
  });

  it('goes back to login when Google sign-in is not configured', async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', '');

    await expectRedirect(
      createEvent('code=abc&state=state-123'),
      '/login?error=google_unavailable'
    );
  });

  it('signs in, creates a session and sends the user to the home page', async () => {
    fetchGoogleProfile.mockResolvedValue(googleProfile);
    signInWithGoogle.mockResolvedValue({
      success: true,
      user: { id: 'user-1', email: 'julia@gmail.com', name: 'Júlia' },
      isNewUser: false
    });

    const cookies = createCookies(validCookies);

    await expectRedirect(createEvent('code=abc&state=state-123', cookies), '/');

    expect(fetchGoogleProfile).toHaveBeenCalledWith(
      expect.objectContaining({ redirectUri: 'http://localhost:5173/login/google/callback' }),
      'abc',
      'verifier-456'
    );
    expect(createSession).toHaveBeenCalledWith('user-1');
    expect(cookies.set).toHaveBeenCalledWith(
      'session',
      'session-token',
      expect.objectContaining({ path: '/', httpOnly: true, sameSite: 'lax' })
    );
    expect(cookies.set).not.toHaveBeenCalledWith(
      'profile_name_hint',
      expect.anything(),
      expect.anything()
    );
  });

  it('returns to the page where the sign-in started, also after a failure', async () => {
    fetchGoogleProfile.mockResolvedValue(googleProfile);
    signInWithGoogle.mockResolvedValue({
      success: true,
      user: { id: 'user-1', email: 'julia@gmail.com', name: 'Júlia' },
      isNewUser: false
    });
    const cookies = () => createCookies({ ...validCookies, login_return_path: '/communities/c-1' });

    await expectRedirect(createEvent('code=abc&state=state-123', cookies()), '/communities/c-1');
    await expectRedirect(
      createEvent('error=access_denied', cookies()),
      '/login?error=google_cancelled&next=%2Fcommunities%2Fc-1'
    );
    await expectRedirect(
      createEvent(
        'code=abc&state=state-123',
        createCookies({ ...validCookies, login_return_path: '//evil.example' })
      ),
      '/'
    );
  });

  it('suggests the Google name to users who still have no name', async () => {
    fetchGoogleProfile.mockResolvedValue(googleProfile);
    signInWithGoogle.mockResolvedValue({
      success: true,
      user: { id: 'user-1', email: 'julia@gmail.com', name: null },
      isNewUser: true
    });

    const cookies = createCookies(validCookies);

    await expectRedirect(createEvent('code=abc&state=state-123', cookies), '/completar-perfil');

    expect(cookies.set).toHaveBeenCalledWith(
      'profile_name_hint',
      'Júlia Almeida',
      expect.objectContaining({ path: '/completar-perfil', httpOnly: true, maxAge: 600 })
    );
  });

  it('refuses Google accounts with an unverified email', async () => {
    fetchGoogleProfile.mockResolvedValue({ ...googleProfile, emailVerified: false });
    signInWithGoogle.mockResolvedValue({ success: false, reason: 'EMAIL_NOT_VERIFIED' });

    await expectRedirect(
      createEvent('code=abc&state=state-123'),
      '/login?error=google_email_not_verified'
    );

    expect(createSession).not.toHaveBeenCalled();
  });

  it('shows a generic error when Google or the database fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchGoogleProfile.mockRejectedValue(new Error('network down'));

    await expectRedirect(createEvent('code=abc&state=state-123'), '/login?error=google_failed');

    expect(createSession).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
