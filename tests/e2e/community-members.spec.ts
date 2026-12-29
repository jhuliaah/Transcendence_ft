import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

type Role = 'OWNER' | 'ADMIN' | 'MEMBER';

async function signIn(page: Page) {
  const user = createTestUser();

  await registerUser(page, user);
  await loginUser(page, user);

  return prisma.user.findUniqueOrThrow({ where: { email: user.email }, select: { id: true } });
}

async function createPerson(name: string) {
  return prisma.user.create({
    data: { email: `e2e-member-${randomUUID()}@example.com`, name },
    select: { id: true }
  });
}

async function createCommunity(members: { userId: string; role: Role }[]) {
  return prisma.community.create({
    data: {
      name: `E2E Members ${randomUUID()}`,
      visibility: 'PUBLIC',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: members.map(({ userId, role }) => ({
          userId,
          role,
          status: 'ACTIVE' as const,
          joinedAt: new Date()
        }))
      }
    },
    select: { id: true, name: true }
  });
}

async function openCommunityInfo(page: Page, communityId: string) {
  await page.goto(`/communities/${communityId}`);
  await page.getByRole('button', { name: 'Sobre a comunidade' }).click();

  return page.getByRole('complementary', { name: 'Sobre a comunidade' });
}

function membershipOf(userId: string, communityId: string) {
  return prisma.communityMembership.findUniqueOrThrow({
    where: { userId_communityId: { userId, communityId } },
    select: { status: true }
  });
}

test.describe('Community members E2E', () => {
  test('a member leaves the community from the info panel', async ({ page }) => {
    const me = await signIn(page);
    const owner = await createPerson('Dona da Comunidade');
    const community = await createCommunity([
      { userId: owner.id, role: 'OWNER' },
      { userId: me.id, role: 'MEMBER' }
    ]);

    const panel = await openCommunityInfo(page, community.id);
    await panel.getByRole('button', { name: 'Sair da comunidade' }).click();

    const dialog = page.getByRole('dialog', { name: `Sair de ${community.name}?` });
    await dialog.getByRole('button', { name: 'Sair', exact: true }).click();

    await expect(page).toHaveURL(/\/communities$/);
    expect((await membershipOf(me.id, community.id)).status).toBe('LEFT');
  });

  test('the only owner is told why they cannot leave', async ({ page }) => {
    const me = await signIn(page);
    const community = await createCommunity([{ userId: me.id, role: 'OWNER' }]);

    const panel = await openCommunityInfo(page, community.id);
    await panel.getByRole('button', { name: 'Sair da comunidade' }).click();

    const dialog = page.getByRole('dialog', { name: `Sair de ${community.name}?` });
    await dialog.getByRole('button', { name: 'Sair', exact: true }).click();

    await expect(dialog.getByRole('alert')).toContainText('único proprietário');
    expect((await membershipOf(me.id, community.id)).status).toBe('ACTIVE');
  });

  test('the owner removes a member, who leaves the list', async ({ page }) => {
    const me = await signIn(page);
    const target = await createPerson('Pessoa Removida');
    const community = await createCommunity([
      { userId: me.id, role: 'OWNER' },
      { userId: target.id, role: 'MEMBER' }
    ]);

    const panel = await openCommunityInfo(page, community.id);
    const members = panel.getByRole('region', { name: /Membros/ });

    await expect(members.getByRole('link', { name: /Pessoa Removida/ })).toBeVisible();
    await members.getByRole('button', { name: 'Remover Pessoa Removida' }).click();

    const dialog = page.getByRole('dialog', { name: 'Remover Pessoa Removida?' });
    await dialog.getByRole('button', { name: 'Remover', exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(members.getByRole('link', { name: /Pessoa Removida/ })).toHaveCount(0);
    await expect(members).toContainText('Membros (1)');
    expect((await membershipOf(target.id, community.id)).status).toBe('REMOVED');
  });

  test('an admin can remove a member but not the owner or another admin', async ({ page }) => {
    const me = await signIn(page);
    const owner = await createPerson('Dona');
    const otherAdmin = await createPerson('Outra Admin');
    const plain = await createPerson('Membro Comum');
    const community = await createCommunity([
      { userId: owner.id, role: 'OWNER' },
      { userId: me.id, role: 'ADMIN' },
      { userId: otherAdmin.id, role: 'ADMIN' },
      { userId: plain.id, role: 'MEMBER' }
    ]);

    const panel = await openCommunityInfo(page, community.id);
    const members = panel.getByRole('region', { name: /Membros/ });

    await expect(members.getByRole('button', { name: 'Remover Membro Comum' })).toBeVisible();
    await expect(members.getByRole('button', { name: 'Remover Dona' })).toHaveCount(0);
    await expect(members.getByRole('button', { name: 'Remover Outra Admin' })).toHaveCount(0);
  });

  test('a regular member sees the list without any remove button', async ({ page }) => {
    const me = await signIn(page);
    const owner = await createPerson('Dona');
    const other = await createPerson('Colega');
    const community = await createCommunity([
      { userId: owner.id, role: 'OWNER' },
      { userId: me.id, role: 'MEMBER' },
      { userId: other.id, role: 'MEMBER' }
    ]);

    const panel = await openCommunityInfo(page, community.id);
    const members = panel.getByRole('region', { name: /Membros/ });

    await expect(members).toContainText('Membros (3)');
    await expect(members.getByRole('button', { name: /^Remover/ })).toHaveCount(0);
  });
});
