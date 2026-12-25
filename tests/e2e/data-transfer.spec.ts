import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

for (const [device, width, height] of [
  ['mobile', 375, 812],
  ['tablet', 768, 1024],
  ['desktop', 1280, 800]
] as const) {
  test(`a member imports projects and downloads them on ${device}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const user = { ...createTestUser(), name: `Dados ${randomUUID().slice(0, 8)}` };
    await registerUser(page, user);
    await loginUser(page, user);
    const { id } = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
      select: { id: true }
    });
    await prisma.community.create({
      data: {
        name: `Dados ${randomUUID().slice(0, 8)}`,
        memberships: { create: { userId: id, status: 'ACTIVE' } }
      }
    });

    await page.goto('/perfil');
    await page.getByRole('link', { name: 'Exportar e importar dados' }).click();

    const upload = (text: string) =>
      page.getByLabel('Arquivo').setInputFiles({
        name: 'projetos.json',
        mimeType: 'application/json',
        buffer: Buffer.from(text)
      });

    await upload('{"projects":[{"title":"","description":"x"}]}');
    await page.getByRole('button', { name: 'Importar' }).click();
    await expect(page.getByText('Projeto 1: Informe o título do projeto.')).toBeVisible();

    await upload('{"projects":[{"title":"Feira","description":"Trocas"}]}');
    await page.getByRole('button', { name: 'Importar' }).click();
    await expect(page.getByText('Importação concluída: 1 projeto(s)')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Baixar tudo em JSON' }).click();
    const content = await readFile(await (await download).path(), 'utf8');
    expect(JSON.parse(content).projects).toMatchObject([{ title: 'Feira', status: 'DRAFT' }]);

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
  });
}

test('a visitor gets no export', async ({ page }) => {
  await page.goto('/perfil/dados/exportar?format=json');
  await expect(page).toHaveURL(/\/login/);
});
