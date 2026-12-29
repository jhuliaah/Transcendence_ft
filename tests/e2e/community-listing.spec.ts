import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, registerUser, loginUser } from './helpers/auth';

async function createCommunity(visibility: 'PUBLIC' | 'PRIVATE') {
  const prisma = getPrisma();

  const owner = await prisma.user.create({
    data: { email: `listing-owner-${randomUUID()}@example.com`, name: 'Listing Owner' },
    select: { id: true }
  });

  return prisma.community.create({
    data: {
      name: `E2E ${visibility} Community ${randomUUID()}`,
      description: 'Uma comunidade de teste.',
      visibility,
      memberships: { create: { userId: owner.id, role: 'OWNER', status: 'ACTIVE' } }
    },
    select: { id: true, name: true }
  });
}

test.describe('Community listing E2E', () => {
  test('a visitor lists public communities and opens the details', async ({ page }) => {
    const community = await createCommunity('PUBLIC');

    await page.goto('/communities');
    await page.getByRole('link', { name: new RegExp(community.name) }).click();

    await expect(page).toHaveURL(`/communities/${community.id}`);
    await expect(page.getByRole('heading', { level: 1, name: community.name })).toBeVisible();
    await expect(page.getByText('Listing Owner')).toBeVisible();
  });

  test('private communities are not listed and their details return 404', async ({ page }) => {
    const community = await createCommunity('PRIVATE');

    await page.goto('/communities');
    await expect(page.getByText(community.name)).toHaveCount(0);

    const response = await page.goto(`/communities/${community.id}`);
    expect(response?.status()).toBe(404);
  });

  test('a visitor searches public communities on the home page', async ({ page }) => {
    const publicOne = await createCommunity('PUBLIC');
    const privateOne = await createCommunity('PRIVATE');

    await page.goto('/');
    const search = page.getByRole('searchbox', { name: 'Pesquisar comunidades públicas' });

    await search.fill(publicOne.name.toUpperCase());
    await search.press('Enter');
    // Wait for the search to reach the address before reading the result: the community is
    // already in the unfiltered list, so the count alone passes before the form was sent, and the
    // next fill would then be lost when the page reloads.
    await expect(page).toHaveURL(/[?&]q=/);
    await expect(page.getByRole('link', { name: new RegExp(publicOne.name) })).toHaveCount(1);

    await search.fill(privateOne.name);
    await search.press('Enter');
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(privateOne.name);
    await expect(page.getByText('Nenhuma comunidade encontrada com esse nome.')).toBeVisible();
  });

  test('a nonexistent community returns 404', async ({ page }) => {
    const response = await page.goto(`/communities/${randomUUID()}`);

    expect(response?.status()).toBe(404);
  });

  test('creating a community leads to its details page with the owner badge', async ({ page }) => {
    const user = createTestUser();
    const name = `E2E Created Community ${randomUUID()}`;

    await registerUser(page, user);
    await loginUser(page, user);

    await page.goto('/communities/new');
    await page.getByLabel('Nome da comunidade').fill(name);
    await page.getByRole('button', { name: 'Criar comunidade' }).click();

    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    // Members see the chat; the community data is behind a button.
    await page.getByRole('button', { name: 'Sobre a comunidade' }).click();
    await expect(page.getByText('Proprietário', { exact: true }).first()).toBeVisible();
  });
});
