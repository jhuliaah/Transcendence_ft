import { expect, test } from '@playwright/test';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

test('the large logo sits at the top of the side margin of both home pages, on wide windows only', async ({
  page
}) => {
  const logo = page.getByTestId('side-logo');
  const user = createTestUser();

  await registerUser(page, user);

  for (const signedIn of [false, true]) {
    if (signedIn) await loginUser(page, user);

    for (const width of [1560, 1880]) {
      await page.setViewportSize({ width, height: 500 });
      await page.goto('/');
      await expect(logo).toBeVisible();

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const position = await logo.evaluate((element) => {
        const { left, right, top } = element.getBoundingClientRect();
        return { left, right, scrolled: window.scrollY, topInPage: top + window.scrollY };
      });

      // It scrolls away with the page instead of following the window.
      expect(position.scrolled).toBeGreaterThan(0);
      expect(position.topInPage).toBeCloseTo(96, 0);

      // Inside the margin: it never reaches the content nor the edge of the window.
      expect(position.left).toBeGreaterThan(0);
      expect(position.right).toBeLessThan((width - 1120) / 2);
    }

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(logo).toBeHidden();
    }
  }

  await page.setViewportSize({ width: 1880, height: 800 });
  await page.goto('/perfil');
  await expect(logo).toHaveCount(0);
});
