import { test, expect } from '@playwright/test';
import { createTestUser, registerUser, loginUser } from './helpers/auth';

test.describe('Authentication E2E', () => {
  async function disableNativeValidation(page: import('@playwright/test').Page) {
    await page.locator('form').evaluate((form) => {
      (form as HTMLFormElement).noValidate = true;
    });
  }

  test('allows a visitor to register an account', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
  });

  test('rejects registration with an existing email', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);

    await page.goto('/cadastro');

    await page.getByLabel('Nome (opcional)').fill(user.name);
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Senha').fill(user.password);

    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.getByRole('alert')).toContainText('Já existe uma conta com este e-mail.');
  });

  test('rejects registration with an invalid email', async ({ page }) => {
    await page.goto('/cadastro');

    await disableNativeValidation(page);

    await page.getByLabel('E-mail').fill('invalid-email');
    await page.getByLabel('Senha').fill('valid-password-123');

    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.getByText('Informe um e-mail válido.')).toBeVisible();
  });

  test('rejects registration with a short password', async ({ page }) => {
    await page.goto('/cadastro');

    await disableNativeValidation(page);

    await page.getByLabel('E-mail').fill('short-password@example.com');
    await page.getByLabel('Senha').fill('1234567');

    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeVisible();
  });

  test('allows a registered user to log in and reach the home page', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
    await loginUser(page, user);

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
  });

  test('rejects login with an incorrect password', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);

    await page.goto('/login');

    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Senha').fill('incorrect-password-123');

    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
  });

  test('rejects login with a nonexistent email', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('E-mail').fill('nonexistent@example.com');
    await page.getByLabel('Senha').fill('some-password-123');

    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
  });

  test('redirects unauthenticated visitors to login', async ({ page }) => {
    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/login$/);
  });

  test('keeps the user authenticated after reloading the home page', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
    await loginUser(page, user);

    await expect(page).toHaveURL('/');

    await page.reload();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
  });

  test('revokes the session after logout', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
    await loginUser(page, user);

    await expect(page).toHaveURL('/');

    // Submit the actual logout form through the browser.
    await page.goto('/perfil');
    await page.getByRole('button', { name: 'Sair da conta' }).click();

    // The endpoint redirects to the home page.
    await expect(page).toHaveURL('/');

    // The revoked session must no longer grant access.
    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/login$/);
  });

  test('redirects unauthenticated visitors away from the profile', async ({ page }) => {
    await page.goto('/perfil');

    await expect(page).toHaveURL(/\/login$/);
  });

  test('allows an authenticated user to access the profile', async ({ page }) => {
    const user = createTestUser();

    await registerUser(page, user);
    await loginUser(page, user);

    await page.goto('/perfil');

    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByRole('heading', { name: user.name })).toBeVisible();
    await expect(page.getByText(user.email)).toBeVisible();
    await expect(page.getByText('Você ainda não participa de nenhuma comunidade.')).toBeVisible();
  });
});
