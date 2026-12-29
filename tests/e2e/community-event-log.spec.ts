import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

async function createCommunityWithMessages(memberId: string, messages: number) {
  const owner = await prisma.user.create({
    data: { email: `e2e-log-${randomUUID()}@example.com`, name: 'Dona do Histórico' }
  });
  const community = await prisma.community.create({
    data: {
      name: `E2E Eventos ${randomUUID()}`,
      visibility: 'PRIVATE',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: [
          { userId: owner.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: memberId, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() }
        ]
      }
    },
    select: { id: true, name: true }
  });

  await prisma.event.createMany({
    data: Array.from({ length: messages }, (_, index) => ({
      communityId: community.id,
      authorId: owner.id,
      kind: 1,
      tags: [['h', community.id]],
      content: `Mensagem número ${index + 1}`
    }))
  });

  return community;
}

async function signIn(page: import('@playwright/test').Page) {
  const user = createTestUser();
  await registerUser(page, user);
  await loginUser(page, user);
  return prisma.user.findUniqueOrThrow({ where: { email: user.email }, select: { id: true } });
}

test.describe('Community event log E2E', () => {
  test('a regular member opens the events from the panel and pages through them', async ({
    page
  }) => {
    const me = await signIn(page);
    const community = await createCommunityWithMessages(me.id, 25);

    await page.goto(`/communities/${community.id}`);
    await page.getByRole('button', { name: 'Sobre a comunidade' }).click();
    await page
      .getByRole('complementary', { name: 'Sobre a comunidade' })
      .getByRole('link', { name: 'Eventos' })
      .click();

    await expect(
      page.getByRole('heading', { level: 1, name: 'Eventos da comunidade' })
    ).toBeVisible();
    await expect(page.getByText('25 eventos')).toBeVisible();

    const events = page.getByRole('list', { name: 'Eventos' }).getByRole('listitem');
    await expect(events).toHaveCount(20);
    await expect(events.first()).toContainText('Mensagem número 25');
    await expect(events.first()).toContainText('Dona do Histórico');

    await page.getByRole('link', { name: 'Próxima' }).click();
    await expect(page.getByText('Página 2 de 2')).toBeVisible();
    await expect(events).toHaveCount(5);
    await expect(events.last()).toContainText('Mensagem número 1');
  });

  test('a member downloads every event as JSON', async ({ page }) => {
    const me = await signIn(page);
    const community = await createCommunityWithMessages(me.id, 3);

    await page.goto(`/communities/${community.id}/eventos`);
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Baixar JSON' }).click();
    const file = await (await download).path();
    const data = JSON.parse(await readFile(file, 'utf8'));

    expect(data.community).toEqual({ id: community.id, name: community.name });
    expect(data.events.map((event: { content: unknown }) => event.content)).toEqual([
      'Mensagem número 1',
      'Mensagem número 2',
      'Mensagem número 3'
    ]);
  });

  test('someone outside the community cannot see or download its events', async ({ page }) => {
    await signIn(page);
    const other = await prisma.user.create({
      data: { email: `e2e-log-${randomUUID()}@example.com`, name: 'Outra' }
    });
    const community = await createCommunityWithMessages(other.id, 1);

    const view = await page.goto(`/communities/${community.id}/eventos`);
    expect(view?.status()).toBe(404);

    const file = await page.request.get(`/communities/${community.id}/eventos/exportar`);
    expect(file.status()).toBe(404);
  });
});
