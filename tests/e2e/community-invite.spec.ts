import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { orderPair } from '../../src/lib/friends/relation';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

type Role = 'OWNER' | 'ADMIN' | 'MEMBER';

async function signIn(page: Page, name?: string) {
  const user = createTestUser();

  await registerUser(page, user);
  await loginUser(page, user);

  return prisma.user.update({
    where: { email: user.email },
    data: name ? { name } : {},
    select: { id: true }
  });
}

async function createPerson(name: string) {
  return prisma.user.create({
    data: { email: `e2e-invite-${randomUUID()}@example.com`, name },
    select: { id: true }
  });
}

async function befriend(userId: string, otherId: string) {
  const [userAId, userBId] = orderPair(userId, otherId);

  await prisma.friendship.create({
    data: { userAId, userBId, requesterId: userId, status: 'ACCEPTED', acceptedAt: new Date() }
  });
}

async function createPrivateCommunity(members: { userId: string; role: Role }[]) {
  return prisma.community.create({
    data: {
      name: `E2E Convite ${randomUUID()}`,
      visibility: 'PRIVATE',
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

async function openInviteDialog(page: Page, community: { id: string; name: string }) {
  await page.goto(`/communities/${community.id}`);
  await page.getByRole('button', { name: 'Sobre a comunidade' }).click();

  const panel = page.getByRole('complementary', { name: 'Sobre a comunidade' });
  await panel
    .getByRole('region', { name: /Membros/ })
    .getByRole('button', { name: 'Convidar' })
    .click();

  return page.getByRole('dialog', { name: `Convidar para ${community.name}` });
}

function pendingInvitations(communityId: string) {
  return prisma.communityInvitation.findMany({
    where: { communityId, status: 'PENDING' },
    select: { invitedUserId: true }
  });
}

test.describe('Community invitation from the panel E2E', () => {
  test('the owner invites a friend and a person found by name', async ({ page }) => {
    const token = randomUUID().slice(0, 8);
    const me = await signIn(page);
    const friend = await createPerson(`Amiga ${token}`);
    const stranger = await createPerson(`Desconhecida ${token}`);
    await befriend(me.id, friend.id);
    const community = await createPrivateCommunity([{ userId: me.id, role: 'OWNER' }]);

    const dialog = await openInviteDialog(page, community);

    await dialog.getByRole('button', { name: `Convidar Amiga ${token}` }).click();
    await expect(dialog.getByRole('status')).toHaveText(`Convite enviado para Amiga ${token}.`);
    await expect(dialog.getByText('Convidado')).toBeVisible();

    await dialog
      .getByRole('searchbox', { name: 'Buscar pessoa pelo nome' })
      .fill(`Desconhecida ${token}`);
    await dialog.getByRole('button', { name: `Convidar Desconhecida ${token}` }).click();
    await expect(dialog.getByRole('status')).toHaveText(
      `Convite enviado para Desconhecida ${token}.`
    );

    const invited = (await pendingInvitations(community.id)).map((row) => row.invitedUserId);
    expect(invited.sort()).toEqual([friend.id, stranger.id].sort());
  });

  test('members already in the community are not offered', async ({ page }) => {
    const token = randomUUID().slice(0, 8);
    const me = await signIn(page);
    const member = await createPerson(`Participante ${token}`);
    const community = await createPrivateCommunity([
      { userId: me.id, role: 'ADMIN' },
      { userId: member.id, role: 'MEMBER' }
    ]);

    const dialog = await openInviteDialog(page, community);
    await dialog
      .getByRole('searchbox', { name: 'Buscar pessoa pelo nome' })
      .fill(`Participante ${token}`);

    await expect(dialog.getByText('Ninguém encontrado com esse nome.')).toBeVisible();
  });

  test('a regular member does not see the invite button', async ({ page }) => {
    const me = await signIn(page);
    const owner = await createPerson('Dona Privada');
    const community = await createPrivateCommunity([
      { userId: owner.id, role: 'OWNER' },
      { userId: me.id, role: 'MEMBER' }
    ]);

    await page.goto(`/communities/${community.id}`);
    await page.getByRole('button', { name: 'Sobre a comunidade' }).click();

    const members = page
      .getByRole('complementary', { name: 'Sobre a comunidade' })
      .getByRole('region', { name: /Membros/ });
    await expect(members.getByRole('link', { name: /Dona Privada/ })).toBeVisible();
    await expect(members.getByRole('button', { name: 'Convidar' })).toHaveCount(0);

    const response = await page.request.get(`/communities/${community.id}/invitations/candidates`);
    expect(response.status()).toBe(403);
  });

  test('the invited person accepts and enters the private community', async ({ browser }) => {
    const token = randomUUID().slice(0, 8);
    const ownerContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const ownerPage = await ownerContext.newPage();
    const guestPage = await guestContext.newPage();

    const owner = await signIn(ownerPage);
    const guest = await signIn(guestPage, `Convidado ${token}`);
    const community = await createPrivateCommunity([{ userId: owner.id, role: 'OWNER' }]);

    const dialog = await openInviteDialog(ownerPage, community);
    await dialog.getByRole('searchbox', { name: 'Buscar pessoa pelo nome' }).fill(token);
    await dialog.getByRole('button', { name: `Convidar Convidado ${token}` }).click();
    await expect(dialog.getByRole('status')).toHaveText(`Convite enviado para Convidado ${token}.`);

    await guestPage.goto(`/communities/${community.id}`);
    await guestPage.getByRole('button', { name: 'Aceitar convite' }).click();

    await expect
      .poll(async () =>
        prisma.communityMembership.findUnique({
          where: { userId_communityId: { userId: guest.id, communityId: community.id } },
          select: { status: true }
        })
      )
      .toEqual({ status: 'ACTIVE' });

    await ownerContext.close();
    await guestContext.close();
  });
});
