import { test, expect } from '@playwright/test';

import { createTestUser, loginUser, registerUser } from './helpers/auth';

test.describe('Community browsing E2E', () => {
  test('what is typed in the community search survives the automatic refresh', async ({ page }) => {
    const user = createTestUser();
    await registerUser(page, user);
    await loginUser(page, user);

    await page.goto('/communities');
    const field = page.getByRole('searchbox', { name: 'Nome ou descrição' });
    await field.fill('horta');
    await page.getByLabel('Ordenar por').selectOption('name');

    const refresh = page.waitForResponse((response) => response.url().includes('/__data.json'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await refresh;

    await expect(field).toHaveValue('horta');
    await expect(page.getByLabel('Ordenar por')).toHaveValue('name');

    await page.getByRole('link', { name: 'Limpar' }).click();
    await expect(field).toHaveValue('');
  });

  test('the home page leads to the full list of communities', async ({ page }) => {
    const user = createTestUser();
    await registerUser(page, user);
    await loginUser(page, user);

    await page.goto('/');
    await page.getByRole('link', { name: 'Explorar todas as comunidades' }).click();

    await expect(page).toHaveURL(/\/communities$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Comunidades' })).toBeVisible();
  });
});
