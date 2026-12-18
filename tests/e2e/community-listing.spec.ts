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
    await page.getByLabel('Community name').fill(name);
    await page.getByRole('button', { name: /create/i }).click();

    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    // Members see the chat; the community data is behind the info button, like WhatsApp Web.
    await page.getByRole('button', { name: 'Dados da comunidade' }).click();
    await expect(page.getByText('Proprietário', { exact: true }).first()).toBeVisible();
  });
});
