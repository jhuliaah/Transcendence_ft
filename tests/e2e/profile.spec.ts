import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const password = 'e2e-password-123';

async function register(page: Page, email: string, name?: string) {
  await page.goto('/cadastro');

  if (name) {
    await page.getByLabel('Nome (opcional)').fill(name);
  }

  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('status')).toContainText('Conta criada');
}

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test.describe('Complete profile E2E', () => {
  test('asks a user without a name to complete the profile after login', async ({ page }) => {
    const email = `e2e-complete-${randomUUID()}@example.com`;

    await register(page, email);
    await login(page, email);

    await expect(page).toHaveURL(/\/completar-perfil$/);
    await expect(page.getByRole('heading', { name: 'Quase lá' })).toBeVisible();
    await expect(page.getByLabel('E-mail')).toHaveValue(email);
    await expect(page.getByLabel('E-mail')).not.toBeEditable();

    await page.getByLabel('Nome').fill('Júlia Almeida');
    await page.getByRole('button', { name: 'Avançar' }).click();

    await expect(page).toHaveURL('/');

    await page.goto('/perfil');
    await expect(page.getByRole('heading', { name: 'Júlia Almeida' })).toBeVisible();

    await page.goto('/completar-perfil');
    await expect(page).toHaveURL('/');
  });

  test('keeps the user on the step when the name is empty', async ({ page }) => {
    const email = `e2e-complete-${randomUUID()}@example.com`;

    await register(page, email);
    await login(page, email);
    await expect(page).toHaveURL(/\/completar-perfil$/);

    await page.locator('main form').evaluate((form) => {
      (form as HTMLFormElement).noValidate = true;
    });
    await page.getByLabel('Nome').fill('   ');
    await page.getByRole('button', { name: 'Avançar' }).click();

    await expect(page.getByText('Informe como você quer ser chamado.')).toBeVisible();
    await expect(page).toHaveURL(/\/completar-perfil$/);
  });

  test('skips the step for users who already have a name', async ({ page }) => {
    const email = `e2e-complete-${randomUUID()}@example.com`;

    await register(page, email, 'Named User');
    await login(page, email);

    await expect(page).toHaveURL('/');
  });

  test('every control of the profile works', async ({ page }) => {
    const email = `e2e-settings-${randomUUID()}@example.com`;

    await register(page, email, 'Settings User');
    await login(page, email);
    await expect(page).toHaveURL('/');
    await page.goto('/perfil');

    const toggle = page.getByRole('checkbox', { name: 'Receber avisos por e-mail' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');

    await page.getByRole('link', { name: 'Editar perfil' }).click();
    await page.getByLabel('Nome').fill('Novo Nome');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page).toHaveURL('/perfil');
    await expect(page.getByRole('heading', { level: 1, name: 'Novo Nome' })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Novo Nome' })).toBeVisible();

    await page.getByRole('button', { name: 'Sair da conta' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Entrar' })).toBeVisible();
  });
});
