import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, registerUser, loginUser } from './helpers/auth';
import type { TestUser } from './helpers/auth';

const prisma = getPrisma();

const requestOptions = {
  headers: {
    Origin: 'http://127.0.0.1:4173'
  }
};

// The logged-in actor gets `actorRole` in a new public community. When the actor is not the
// owner, a separate owner is created so the community always has one.
async function createCommunity(actor: TestUser, actorRole: 'OWNER' | 'ADMIN' | 'MEMBER') {
  const actorRecord = await prisma.user.findUniqueOrThrow({
    where: { email: actor.email },
    select: { id: true }
  });

  const owner =
    actorRole === 'OWNER'
      ? actorRecord
      : await prisma.user.create({
          data: { email: `owner-${randomUUID()}@example.com`, name: 'E2E Community Owner' },
          select: { id: true }
        });

  const community = await prisma.community.create({
    data: {
      name: `E2E Deletion Community ${randomUUID()}`,
      visibility: 'PUBLIC',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: [
          { userId: owner.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
          ...(actorRole === 'OWNER'
            ? []
            : [
                {
                  userId: actorRecord.id,
                  role: actorRole,
                  status: 'ACTIVE' as const,
                  joinedAt: new Date()
                }
              ])
        ]
      }
    },
    select: { id: true, name: true }
  });

  return { ...community, ownerId: owner.id, actorId: actorRecord.id };
}

async function signIn(page: Parameters<typeof registerUser>[0]) {
  const user = createTestUser();

  await registerUser(page, user);
  await loginUser(page, user);

  return user;
}

test.describe('Community deletion E2E', () => {
  test('lets the owner remove the community from the settings page, after confirming', async ({
    page
  }) => {
    const owner = await signIn(page);
    const community = await createCommunity(owner, 'OWNER');

    await page.goto(`/communities/${community.id}/settings`);

    await page.getByRole('button', { name: 'Remover comunidade' }).click();

    // The confirmation comes first and nothing was removed yet.
    const dialog = page.getByRole('dialog', { name: 'Remover esta comunidade?' });

    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('deixará de estar disponível');
    expect(
      (await prisma.community.findUniqueOrThrow({ where: { id: community.id } })).deletedAt
    ).toBeNull();

    // Cancelling keeps the community.
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    expect(
      (await prisma.community.findUniqueOrThrow({ where: { id: community.id } })).deletedAt
    ).toBeNull();

    // Confirming removes it and goes back to the list with a message.
    await page.getByRole('button', { name: 'Remover comunidade' }).click();
    await page
      .getByRole('dialog', { name: 'Remover esta comunidade?' })
      .getByRole('button', { name: 'Sim, remover comunidade' })
      .click();

    await expect(page).toHaveURL(/\/communities\?removida=1$/);
    await expect(page.getByRole('status')).toContainText('A comunidade foi removida');

    expect(
      (await prisma.community.findUniqueOrThrow({ where: { id: community.id } })).deletedAt
    ).not.toBeNull();
  });

  test('stops listing the community and blocks direct navigation to it', async ({ page }) => {
    const owner = await signIn(page);
    const community = await createCommunity(owner, 'OWNER');

    await page.goto('/communities');
    await expect(page.getByText(community.name)).toBeVisible();

    const response = await page.request.delete(`/communities/${community.id}`, requestOptions);

    expect(response.status()).toBe(204);

    await page.goto('/communities');
    await expect(page.getByText(community.name)).toHaveCount(0);

    for (const path of [`/communities/${community.id}`, `/communities/${community.id}/settings`]) {
      const navigation = await page.goto(path);

      expect(navigation?.status()).toBe(404);
    }

    const members = await page.request.get(
      `/communities/${community.id}/join-requests`,
      requestOptions
    );

    expect(members.status()).toBe(404);
  });

  test('shows the owner a link to the settings, where the removal is offered', async ({ page }) => {
    const owner = await signIn(page);
    const community = await createCommunity(owner, 'OWNER');

    await page.goto(`/communities/${community.id}`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Sobre a comunidade' }).click();
    await page.getByRole('link', { name: 'Configurações' }).click();

    await expect(page).toHaveURL(new RegExp(`/communities/${community.id}/settings$`));
    await expect(page.getByRole('button', { name: 'Remover comunidade' })).toBeVisible();
  });

  for (const role of ['ADMIN', 'MEMBER'] as const) {
    test(`does not offer the removal to an active ${role}`, async ({ page }) => {
      const actor = await signIn(page);
      const community = await createCommunity(actor, role);

      await page.goto(`/communities/${community.id}`);

      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: 'Sobre a comunidade' }).click();
      await expect(page.getByRole('heading', { name: 'Sobre a comunidade' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Remover comunidade' })).toHaveCount(0);

      // Typing the address does not help: the settings page is closed to them.
      const navigation = await page.goto(`/communities/${community.id}/settings`);

      expect(navigation?.status()).toBeGreaterThanOrEqual(403);
      await expect(page.getByRole('button', { name: 'Remover comunidade' })).toHaveCount(0);
    });

    test(`refuses a direct request to remove the community from an active ${role}`, async ({
      page
    }) => {
      const actor = await signIn(page);
      const community = await createCommunity(actor, role);

      const response = await page.request.delete(`/communities/${community.id}`, requestOptions);

      expect(response.status()).toBe(403);
      expect(
        (await prisma.community.findUniqueOrThrow({ where: { id: community.id } })).deletedAt
      ).toBeNull();
    });
  }

  test('refuses a request without a session and one from someone outside the community', async ({
    page,
    request
  }) => {
    await signIn(page);

    // Someone else's community: owned by a user that is not the logged-in one.
    const other = await prisma.user.create({
      data: { email: `other-${randomUUID()}@example.com`, name: 'Other Owner' },
      select: { id: true }
    });
    const community = await prisma.community.create({
      data: {
        name: `E2E Deletion Foreign ${randomUUID()}`,
        memberships: { create: { userId: other.id, role: 'OWNER', status: 'ACTIVE' } }
      },
      select: { id: true }
    });

    const anonymous = await request.delete(`/communities/${community.id}`, requestOptions);

    expect(anonymous.status()).toBe(401);

    const outsiderResponse = await page.request.delete(
      `/communities/${community.id}`,
      requestOptions
    );

    expect(outsiderResponse.status()).toBe(404);
    expect(
      (await prisma.community.findUniqueOrThrow({ where: { id: community.id } })).deletedAt
    ).toBeNull();
  });

  test('answers a repeated or unknown removal consistently', async ({ page }) => {
    const owner = await signIn(page);
    const community = await createCommunity(owner, 'OWNER');

    expect(
      (await page.request.delete(`/communities/${community.id}`, requestOptions)).status()
    ).toBe(204);
    expect(
      (await page.request.delete(`/communities/${community.id}`, requestOptions)).status()
    ).toBe(410);
    expect(
      (await page.request.delete(`/communities/${randomUUID()}`, requestOptions)).status()
    ).toBe(404);
  });

  test('notifies the other members, who can no longer open the community', async ({
    page,
    browser
  }) => {
    const owner = await signIn(page);
    const community = await createCommunity(owner, 'OWNER');

    const memberUser = createTestUser();
    const memberContext = await browser.newContext({ baseURL: 'http://127.0.0.1:4173' });
    const memberPage = await memberContext.newPage();

    await registerUser(memberPage, memberUser);
    await loginUser(memberPage, memberUser);

    const member = await prisma.user.findUniqueOrThrow({
      where: { email: memberUser.email },
      select: { id: true }
    });

    await prisma.communityMembership.create({
      data: {
        userId: member.id,
        communityId: community.id,
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: new Date()
      }
    });

    expect(
      (await page.request.delete(`/communities/${community.id}`, requestOptions)).status()
    ).toBe(204);

    await memberPage.goto('/notificacoes');
    await expect(memberPage.getByText('Comunidade removida').first()).toBeVisible();

    const navigation = await memberPage.goto(`/communities/${community.id}`);

    expect(navigation?.status()).toBe(404);

    await memberContext.close();
  });
});
