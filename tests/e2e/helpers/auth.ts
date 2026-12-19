import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

export type TestUser = {
  name: string;
  email: string;
  password: string;
};

export function createTestUser(): TestUser {
  return {
    name: 'E2E Test User',
    email: `e2e-${randomUUID()}@example.com`,
    password: 'e2e-password-123'
  };
}

export async function registerUser(page: Page, user: TestUser) {
  await page.goto('/cadastro');

  // Wait until Svelte hydration is complete before interacting with the form.
  await expect(page.locator('[data-testid="registration-form"]')).toHaveAttribute(
    'data-hydrated',
    'true'
  );

  await page.getByLabel('Nome (opcional)').fill(user.name);
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill(user.password);

  await page.getByRole('button', { name: 'Criar conta' }).click();

  await expect(page.getByRole('status')).toContainText('Conta criada');
}

export async function loginUser(page: Page, user: TestUser) {
  await page.goto('/login');

  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill(user.password);

  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page).toHaveURL('/');
}
