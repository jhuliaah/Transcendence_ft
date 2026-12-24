import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type Page } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

async function signInNewUser(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = createTestUser();

  await registerUser(page, user);

  const record = await prisma.user.findUniqueOrThrow({
    where: { email: user.email },
    select: { id: true, name: true }
  });

  expect(record.name).toBe(user.name);

  await loginUser(page, user);

  return { page, id: record.id };
}

async function createCommunity(memberIds: string[]) {
  return prisma.community.create({
    data: {
      name: `E2E Chat Community ${randomUUID()}`,
      visibility: 'PUBLIC',
      memberships: {
        create: memberIds.map((userId, index) => ({
          userId,
          role: index === 0 ? ('OWNER' as const) : ('MEMBER' as const),
          status: 'ACTIVE' as const,
          joinedAt: new Date()
        }))
      }
    },
    select: { id: true }
  });
}

async function openChat(page: Page, communityId: string) {
  await page.goto(`/communities/${communityId}`);
  await expect(page.getByTestId('chat-status')).toHaveAttribute('data-status', 'live');
}

async function send(page: Page, text: string) {
  await page.getByLabel('Mensagem').fill(text);
  await page.getByRole('button', { name: 'Enviar' }).click();
}

test.describe('Community chat E2E', () => {
  test('a message sent by one member appears for the other, and stays after reloading', async ({
    browser
  }) => {
    const alice = await signInNewUser(browser);
    const bob = await signInNewUser(browser);
    const community = await createCommunity([alice.id, bob.id]);

    await openChat(alice.page, community.id);
    await openChat(bob.page, community.id);

    await send(alice.page, 'Olá, comunidade!');

    await expect(bob.page.getByTestId('chat-message')).toContainText(['Olá, comunidade!']);
    // Alice sees it as her own bubble; Bob sees it from Alice.
    await expect(
      alice.page.locator('[data-testid="chat-message"][data-mine="true"]')
    ).toContainText(['Olá, comunidade!']);
    await expect(bob.page.locator('[data-testid="chat-message"][data-mine="false"]')).toContainText(
      ['Olá, comunidade!']
    );
    // Confirmed by the server: no longer pending.
    await expect(alice.page.getByTestId('chat-pending')).toHaveCount(0);

    // The author's name leads to their profile, where Bob can add Alice as a friend.
    const authorLink = bob.page
      .locator('[data-testid="chat-message"][data-mine="false"]')
      .getByRole('link');
    await expect(authorLink).toHaveAttribute('href', `/perfil/${alice.id}`);

    // The history comes back from the database.
    await bob.page.reload();
    await expect(bob.page.getByTestId('chat-status')).toHaveAttribute('data-status', 'live');
    await expect(bob.page.getByTestId('chat-message')).toContainText(['Olá, comunidade!']);
  });

  test('the home page counts unread messages until the chat is opened', async ({ browser }) => {
    const alice = await signInNewUser(browser);
    const bob = await signInNewUser(browser);
    const community = await createCommunity([alice.id, bob.id]);

    await openChat(alice.page, community.id);
    await send(alice.page, 'Primeira');
    await send(alice.page, 'Segunda');
    await expect(alice.page.getByTestId('chat-message')).toHaveCount(2);

    await bob.page.goto('/');
    await expect(bob.page.getByText('2 novas')).toBeVisible();

    await openChat(bob.page, community.id);
    await bob.page.goto('/');
    await expect(bob.page.getByText('E2E Test User: Segunda')).toBeVisible();
    await expect(bob.page.getByText(/novas?$/)).toHaveCount(0);

    // What I wrote myself is never unread.
    await alice.page.goto('/');
    await expect(alice.page.getByText(/novas?$/)).toHaveCount(0);
  });

  test('shows message content as text, never as HTML', async ({ browser }) => {
    const alice = await signInNewUser(browser);
    const community = await createCommunity([alice.id]);

    await openChat(alice.page, community.id);

    const payload = '<img src=x onerror="window.__xss = true">';
    await send(alice.page, payload);

    await expect(alice.page.getByTestId('chat-message')).toContainText([payload]);
    await expect(alice.page.locator('[data-testid="chat-message"] img')).toHaveCount(0);
    expect(await alice.page.evaluate(() => (window as { __xss?: boolean }).__xss)).toBeUndefined();
  });

  test('a member removed while the chat is open stops receiving it', async ({ browser }) => {
    const owner = await signInNewUser(browser);
    const member = await signInNewUser(browser);
    const community = await createCommunity([owner.id, member.id]);

    await openChat(owner.page, community.id);
    await openChat(member.page, community.id);

    await send(owner.page, 'Antes da remoção');
    await expect(member.page.getByTestId('chat-message')).toContainText(['Antes da remoção']);

    const removal = await owner.page.request.delete(
      `/communities/${community.id}/members/${member.id}`,
      { headers: { origin: new URL(owner.page.url()).origin } }
    );
    expect(removal.ok()).toBe(true);
    await expect(member.page.getByTestId('chat-status')).not.toHaveAttribute('data-status', 'live');

    await send(owner.page, 'Depois da remoção');
    await expect(owner.page.getByTestId('chat-message')).toContainText(['Depois da remoção']);
    await expect(member.page.getByText('Depois da remoção')).toHaveCount(0);
  });

  test('is not shown to someone who is not a member', async ({ browser }) => {
    const owner = await signInNewUser(browser);
    const outsider = await signInNewUser(browser);
    const community = await createCommunity([owner.id]);

    await outsider.page.goto(`/communities/${community.id}`);

    await expect(outsider.page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(outsider.page.getByLabel('Mensagem')).toHaveCount(0);
  });
});
