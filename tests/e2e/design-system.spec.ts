import { expect, test, type Page } from '@playwright/test';

async function openShowcase(page: Page) {
  await page.goto('/design');
  await expect(page.getByRole('main')).toHaveAttribute('data-hydrated', 'true');
}

test.describe('Design system E2E', () => {
  test('renders the showcase without console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/design');

    await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Comunidades' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('opens the modal and closes it with Escape', async ({ page }) => {
    await openShowcase(page);

    await page.getByRole('button', { name: 'Abrir modal' }).click();
    const dialog = page.getByRole('dialog', { name: 'Crie sua comunidade' });

    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Nome da comunidade')).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(dialog).toBeHidden();
  });

  test('changes the segmented control with the keyboard', async ({ page }) => {
    await openShowcase(page);

    await page.getByRole('radio', { name: 'Minhas' }).focus();
    await page.keyboard.press('ArrowRight');

    await expect(page.getByRole('radio', { name: 'Descobrir' })).toBeFocused();
    await expect(page.getByRole('radio', { name: 'Descobrir' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });
});
