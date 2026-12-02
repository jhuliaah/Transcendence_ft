import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './+server';

function createCookies() {
  return { set: vi.fn() };
}

function createEvent(cookies = createCookies()) {
  return {
    url: new URL('http://localhost:5173/login/google'),
    cookies
  } as unknown as Parameters<typeof GET>[0];
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /login/google', () => {
  it('goes back to login when Google sign-in is not configured', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');

    expect(() => GET(createEvent())).toThrow(
      expect.objectContaining({ status: 303, location: '/login?error=google_unavailable' })
    );
  });

  it('stores state and verifier cookies and redirects to Google', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('GOOGLE_REDIRECT_URI', '');

    const cookies = createCookies();
    let location = '';

    try {
      GET(createEvent(cookies));
    } catch (redirect) {
      expect(redirect).toMatchObject({ status: 302 });
      location = (redirect as { location: string }).location;
    }

    const url = new URL(location);
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5173/login/google/callback'
    );

    const [stateCall, verifierCall] = cookies.set.mock.calls;
    expect(stateCall[0]).toBe('google_oauth_state');
    expect(verifierCall[0]).toBe('google_code_verifier');
    expect(url.searchParams.get('state')).toBe(stateCall[1]);

    for (const call of cookies.set.mock.calls) {
      expect(call[2]).toMatchObject({
        path: '/login/google',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 600
      });
    }
  });
});
