import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { authenticateUser, createSession } = vi.hoisted(() => ({
  authenticateUser: vi.fn(),
  createSession: vi.fn()
}));

vi.mock('../../lib/server/services/auth', () => ({
  authenticateUser,
  createSession
}));

import { actions, load } from './+page.server';

function createRequest(data: Record<string, string>) {
  const formData = new FormData();

  for (const [key, value] of Object.entries(data)) {
    formData.set(key, value);
  }

  return new Request('http://localhost/login', {
    method: 'POST',
    body: formData
  });
}

const createCookies = () => ({
  set: vi.fn()
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('login action', () => {
  it('rejects invalid form data', async () => {
    const cookies = createCookies();

    const result = await actions.default({
      request: createRequest({
        email: 'invalid-email',
        password: ''
      }),
      cookies,
      url: new URL('http://localhost/login')
    } as never);

    expect(result).toMatchObject({
      status: 400,
      data: {
        success: false
      }
    });

    expect(authenticateUser).not.toHaveBeenCalled();
    expect(createSession).not.toHaveBeenCalled();
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('rejects invalid credentials', async () => {
    authenticateUser.mockResolvedValue({
      success: false,
      reason: 'INVALID_CREDENTIALS'
    });

    const cookies = createCookies();

    const result = await actions.default({
      request: createRequest({
        email: 'user@example.com',
        password: 'wrong-password'
      }),
      cookies,
      url: new URL('http://localhost/login')
    } as never);

    expect(result).toMatchObject({
      status: 400,
      data: {
        success: false,
        message: 'E-mail ou senha incorretos.'
      }
    });

    expect(createSession).not.toHaveBeenCalled();
    expect(cookies.set).not.toHaveBeenCalled();
  });

  it('creates a session and sets the authentication cookie', async () => {
    authenticateUser.mockResolvedValue({
      success: true,
      user: {
        id: 'user-1',
        email: 'user@example.com',
        name: 'Test User'
      }
    });

    const expiresAt = new Date(Date.now() + 60_000);

    createSession.mockResolvedValue({
      token: 'session-token',
      expiresAt,
      maxAge: 604800
    });

    const cookies = createCookies();

    await expect(
      actions.default({
        request: createRequest({
          email: 'user@example.com',
          password: 'password123'
        }),
        cookies,
        url: new URL('http://localhost/login')
      } as never)
    ).rejects.toMatchObject({
      status: 303,
      location: '/'
    });

    expect(createSession).toHaveBeenCalledWith('user-1');

    expect(cookies.set).toHaveBeenCalledWith(
      'session',
      'session-token',
      expect.objectContaining({
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        expires: expiresAt,
        maxAge: 604800
      })
    );
  });
});

describe('login return path', () => {
  async function signIn(next: string, name: string | null = 'Test User') {
    authenticateUser.mockResolvedValue({
      success: true,
      user: { id: 'user-1', email: 'user@example.com', name }
    });
    createSession.mockResolvedValue({ token: 't', expiresAt: new Date(), maxAge: 1 });

    return actions.default({
      request: createRequest({ email: 'user@example.com', password: 'password123' }),
      cookies: createCookies(),
      url: new URL(`http://localhost/login?next=${encodeURIComponent(next)}`)
    } as never);
  }

  it.each([
    ['/communities/c-1', '/communities/c-1'],
    ['//evil.example', '/'],
    ['https://evil.example', '/']
  ])('after %s goes to %s', async (next, location) => {
    await expect(signIn(next)).rejects.toMatchObject({ status: 303, location });
  });

  it('asks for the missing name first, keeping the way back', async () => {
    await expect(signIn('/communities/c-1', null)).rejects.toMatchObject({
      location: '/completar-perfil?next=%2Fcommunities%2Fc-1'
    });
  });
});

describe('login load', () => {
  function createLoadEvent(query = '') {
    return {
      url: new URL(`http://localhost/login${query}`)
    } as Parameters<typeof load>[0];
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('hides the Google button when Google sign-in is not configured', async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');

    await expect(load(createLoadEvent())).resolves.toEqual({
      next: '',
      googleEnabled: false,
      oauthError: null
    });
  });

  it('shows the Google button when credentials are configured', async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');

    await expect(load(createLoadEvent())).resolves.toEqual({
      next: '',
      googleEnabled: true,
      oauthError: null
    });
  });

  it.each([
    ['google_cancelled', 'O login com o Google foi cancelado.'],
    ['google_failed', 'Não foi possível entrar com o Google. Tente de novo.'],
    ['google_unavailable', 'O login com o Google não está disponível agora.'],
    ['google_email_not_verified', 'O e-mail da sua conta Google não foi verificado.']
  ])('translates the %s error into a message', async (code, message) => {
    await expect(load(createLoadEvent(`?error=${code}`))).resolves.toMatchObject({
      oauthError: message
    });
  });

  it('ignores unknown error codes', async () => {
    await expect(load(createLoadEvent('?error=<script>'))).resolves.toMatchObject({
      oauthError: null
    });
  });
});
