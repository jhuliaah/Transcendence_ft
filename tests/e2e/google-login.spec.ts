import { expect, test } from '@playwright/test';

test.describe('Google sign-in E2E', () => {
  test('shows the Google button on the login page', async ({ page }) => {
    await page.goto('/login');

    const button = page.getByRole('link', { name: 'Fazer login com o Google' });

    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('href', '/login/google');
  });

  test('redirects to Google with state and PKCE', async ({ page }) => {
    const response = await page.request.get('/login/google', { maxRedirects: 0 });

    expect(response.status()).toBe(302);

    const location = new URL(response.headers()['location']);

    expect(location.origin).toBe('https://accounts.google.com');
    expect(location.searchParams.get('client_id')).toBe('e2e-google-client-id');
    expect(location.searchParams.get('redirect_uri')).toBe(
      'http://127.0.0.1:4173/login/google/callback'
    );
    expect(location.searchParams.get('scope')).toBe('openid email profile');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('state')).toBeTruthy();

    const cookies = response.headersArray().filter((header) => header.name === 'set-cookie');
    const stateCookie = cookies.find((cookie) => cookie.value.startsWith('google_oauth_state='));

    expect(stateCookie?.value).toContain(
      `google_oauth_state=${location.searchParams.get('state')}`
    );
    expect(stateCookie?.value).toContain('HttpOnly');
  });

  test('rejects a callback with a forged state', async ({ page }) => {
    await page.goto('/login/google/callback?code=fake-code&state=forged-state');

    await expect(page).toHaveURL(/\/login\?error=google_failed$/);
    await expect(page.getByRole('alert')).toContainText('Não foi possível entrar com o Google.');
  });

  test('explains when the user cancels on the Google screen', async ({ page }) => {
    await page.goto('/login/google/callback?error=access_denied');

    await expect(page.getByRole('alert')).toContainText('O login com o Google foi cancelado.');
  });
});
