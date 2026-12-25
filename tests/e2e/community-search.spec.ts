import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, registerUser, loginUser } from './helpers/auth';

const prisma = getPrisma();
const marker = `e2e-busca-${randomUUID().slice(0, 8)}`;

const names = Array.from({ length: 12 }, (_, i) => `${marker} ${String(i + 1).padStart(2, '0')}`);

const description = `${marker}-descricao-especial`;

const membersSortUser = createTestUser();
const participationUser = createTestUser();

test.beforeAll(async () => {
  await prisma.community.createMany({
    data: names.map((name, index) => ({
      name,
      description: index === 4 ? description : `Descrição ${name}`,
      visibility: 'PUBLIC',
      joinPolicy: index === 4 ? 'APPROVAL' : 'OPEN'
    }))
  });
});

test.afterAll(async () => {
  await prisma.community.deleteMany({
    where: { name: { startsWith: marker } }
  });

  await prisma.user.deleteMany({
    where: {
      email: {
        in: [membersSortUser.email, participationUser.email]
      }
    }
  });
});

test.describe('Community advanced search E2E', () => {
  for (const [device, width, height] of [
    ['mobile', 375, 812],
    ['tablet', 768, 1024],
    ['desktop', 1280, 800]
  ] as const) {
    test(`search, order and pagination work on ${device}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/communities');

      await page.getByRole('searchbox', { name: 'Nome ou descrição' }).fill(marker);
      await page.getByLabel('Ordenar por').selectOption('name');
      await page.getByRole('button', { name: 'Buscar' }).click();

      await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(marker);

      const list = page.getByRole('list', { name: 'Comunidades públicas' }).getByRole('listitem');

      await expect(list).toHaveCount(10);
      await expect(page.getByText('12 comunidades')).toBeVisible();
      await expect(list.first()).toContainText(names[0]);

      await page.getByRole('link', { name: 'Próxima' }).click();

      await expect(page).toHaveURL(/page=2/);
      await expect(page.getByText('Página 2 de 2')).toBeVisible();

      await expect(list).toHaveCount(2);
      await expect(list.nth(0)).toContainText(names[10]);
      await expect(list.nth(1)).toContainText(names[11]);

      await expect(page.getByRole('searchbox', { name: 'Nome ou descrição' })).toHaveValue(marker);
      await expect(page.getByLabel('Ordenar por')).toHaveValue('name');

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      ).toBe(true);
    });
  }

  test('filters communities by entry policy', async ({ page }) => {
    await page.goto('/communities');

    await page.getByRole('searchbox', { name: 'Nome ou descrição' }).fill(marker);
    await page.getByLabel('Entrada').selectOption('approval');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect.poll(() => new URL(page.url()).searchParams.get('entry')).toBe('approval');

    const list = page.getByRole('list', { name: 'Comunidades públicas' }).getByRole('listitem');

    await expect(page.getByText('1 comunidade')).toBeVisible();
    await expect(list).toHaveCount(1);
    await expect(list).toContainText(names[4]);
  });

  test('searches community descriptions case-insensitively', async ({ page }) => {
    await page.goto('/communities');

    await page
      .getByRole('searchbox', { name: 'Nome ou descrição' })
      .fill(`${marker}-DESCRICAO-ESPECIAL`);

    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect
      .poll(() => new URL(page.url()).searchParams.get('q'))
      .toBe(`${marker}-DESCRICAO-ESPECIAL`);

    const list = page.getByRole('list', { name: 'Comunidades públicas' }).getByRole('listitem');

    await expect(page.getByText('1 comunidade')).toBeVisible();
    await expect(list).toHaveCount(1);
    await expect(list).toContainText(names[4]);
  });

  test('orders communities by active member count', async ({ page }) => {
    await registerUser(page, membersSortUser);
    await loginUser(page, membersSortUser);

    const databaseUser = await prisma.user.findUniqueOrThrow({
      where: { email: membersSortUser.email },
      select: { id: true }
    });

    const mostMembersCommunity = await prisma.community.findFirstOrThrow({
      where: { name: names[6] },
      select: { id: true }
    });

    await prisma.communityMembership.create({
      data: {
        userId: databaseUser.id,
        communityId: mostMembersCommunity.id,
        role: 'MEMBER',
        status: 'ACTIVE'
      }
    });

    await page.goto('/communities');
    await page.getByRole('searchbox', { name: 'Nome ou descrição' }).fill(marker);
    await page.getByLabel('Ordenar por').selectOption('members');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect.poll(() => new URL(page.url()).searchParams.get('sort')).toBe('members');

    const list = page.getByRole('list', { name: 'Comunidades públicas' }).getByRole('listitem');

    await expect(list.first()).toContainText(names[6]);
  });

  test('filters communities by the authenticated user participation', async ({ page }) => {
    await registerUser(page, participationUser);
    await loginUser(page, participationUser);

    const databaseUser = await prisma.user.findUniqueOrThrow({
      where: { email: participationUser.email },
      select: { id: true }
    });

    const memberCommunity = await prisma.community.findFirstOrThrow({
      where: { name: names[6] },
      select: { id: true }
    });

    await prisma.communityMembership.create({
      data: {
        userId: databaseUser.id,
        communityId: memberCommunity.id,
        role: 'MEMBER',
        status: 'ACTIVE'
      }
    });

    await page.goto('/communities');

    await page.getByRole('searchbox', { name: 'Nome ou descrição' }).fill(marker);
    await page.getByLabel('Participação').selectOption('member');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect.poll(() => new URL(page.url()).searchParams.get('mine')).toBe('member');

    const list = page.getByRole('list', { name: 'Comunidades públicas' }).getByRole('listitem');

    await expect(page.getByText('1 comunidade')).toBeVisible();
    await expect(list).toHaveCount(1);
    await expect(list).toContainText(names[6]);

    await page.getByLabel('Participação').selectOption('other');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect.poll(() => new URL(page.url()).searchParams.get('mine')).toBe('other');

    await expect(page.getByText('11 comunidades')).toBeVisible();
    await expect(list).toHaveCount(10);

    for (let index = 0; index < 10; index++) {
      await expect(list.nth(index)).not.toContainText(names[6]);
    }
  });

  test('clears search filters', async ({ page }) => {
    await page.goto(`/communities?q=${encodeURIComponent(marker)}&entry=approval&sort=name`);

    await expect(page.getByText('1 comunidade')).toBeVisible();

    await page.getByRole('link', { name: 'Limpar' }).click();

    await expect(page).toHaveURL(/\/communities$/);
    await expect(page.getByRole('searchbox', { name: 'Nome ou descrição' })).toHaveValue('');
    await expect(page.getByLabel('Entrada')).toHaveValue('all');
    await expect(page.getByLabel('Ordenar por')).toHaveValue('recent');
  });
});
