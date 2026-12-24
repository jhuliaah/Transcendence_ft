import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';

const prisma = getPrisma();
const marker = `e2e-busca-${randomUUID().slice(0, 8)}`;
const names = Array.from({ length: 11 }, (_, i) => `${marker} ${String(i + 1).padStart(2, '0')}`);

test.beforeAll(async () => {
  await prisma.community.createMany({ data: names.map((name) => ({ name })) });
});

test.afterAll(async () => {
  await prisma.community.deleteMany({ where: { name: { startsWith: marker } } });
});

for (const [device, width, height] of [
  ['mobile', 375, 812],
  ['tablet', 768, 1024],
  ['desktop', 1280, 800]
] as const) {
  test(`search, order and pages work on ${device}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/communities');

    await page.getByRole('searchbox', { name: 'Nome ou descrição' }).fill(marker);
    await page.getByLabel('Ordenar por').selectOption('name');
    await page.getByRole('button', { name: 'Buscar' }).click();

    const list = page.getByRole('list', { name: 'Comunidades públicas' }).getByRole('listitem');
    await expect(list).toHaveCount(10);
    await expect(page.getByText('11 comunidades')).toBeVisible();

    await page.getByRole('link', { name: 'Próxima' }).click();
    await expect(page.getByText('Página 2 de 2')).toBeVisible();
    await expect(list).toHaveCount(1);
    await expect(list).toContainText(names[10]);
    // The filters survive the change of page, and nothing overflows the screen.
    await expect(page.getByLabel('Ordenar por')).toHaveValue('name');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
  });
}
