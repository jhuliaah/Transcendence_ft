import { test, expect } from '@playwright/test';

test.describe('Legal pages E2E', () => {
  test('a visitor reaches the privacy policy from the footer without logging in', async ({
    page
  }) => {
    await page.goto('/');

    await page
      .getByRole('navigation', { name: 'Rodapé' })
      .getByRole('link', { name: 'Política de Privacidade' })
      .click();

    await expect(page).toHaveURL('/privacidade');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Política de Privacidade' })
    ).toBeVisible();
  });

  test('a visitor reaches the terms of service from the footer without logging in', async ({
    page
  }) => {
    await page.goto('/');

    await page
      .getByRole('navigation', { name: 'Rodapé' })
      .getByRole('link', { name: 'Termos de Serviço' })
      .click();

    await expect(page).toHaveURL('/termos');
    await expect(page.getByRole('heading', { level: 1, name: 'Termos de Serviço' })).toBeVisible();
  });
});
