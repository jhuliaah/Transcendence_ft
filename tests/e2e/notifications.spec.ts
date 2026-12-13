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

async function getUserId(user: TestUser): Promise<string> {
  const record = await prisma.user.findUniqueOrThrow({
    where: { email: user.email },
    select: { id: true }
  });

  return record.id;
}

async function createCommunity(ownerId: string): Promise<{ id: string; name: string }> {
  const name = `E2E Notification Community ${randomUUID()}`;

  return prisma.community.create({
    data: {
      name,
      visibility: 'PUBLIC',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: {
          userId: ownerId,
          role: 'OWNER',
          status: 'ACTIVE'
        }
      }
    },
    select: {
      id: true,
      name: true
    }
  });
}

test('receives invitations, displays notifications and marks them as read', async ({
  page,
  browser
}) => {
  const actor = createTestUser();
  const recipient = createTestUser();

  const recipientPage = await browser.newPage();

  try {
    await registerUser(page, actor);
    await loginUser(page, actor);

    await registerUser(recipientPage, recipient);
    await loginUser(recipientPage, recipient);

    const actorId = await getUserId(actor);
    const recipientId = await getUserId(recipient);

    const firstCommunity = await createCommunity(actorId);
    const secondCommunity = await createCommunity(actorId);

    const firstResponse = await page.request.post(`/communities/${firstCommunity.id}/invitations`, {
      ...requestOptions,
      data: {
        invitedUserId: recipientId
      }
    });

    expect(firstResponse.status()).toBe(201);

    const secondResponse = await page.request.post(
      `/communities/${secondCommunity.id}/invitations`,
      {
        ...requestOptions,
        data: {
          invitedUserId: recipientId
        }
      }
    );

    expect(secondResponse.status()).toBe(201);

    await recipientPage.goto('/dashboard');

    const notificationBell = recipientPage.getByRole('link', {
      name: 'Notificações: 2 não lidas'
    });

    await expect(notificationBell).toBeVisible();

    await notificationBell.click();

    await expect(recipientPage.getByRole('heading', { name: 'Notificações' })).toBeVisible();

    await expect(
      recipientPage.getByRole('heading', {
        name: 'Novo convite para comunidade'
      })
    ).toHaveCount(2);

    await expect(
      recipientPage.getByText(
        `Você recebeu um convite para participar da comunidade ${firstCommunity.name}.`,
        { exact: true }
      )
    ).toBeVisible();

    await expect(
      recipientPage.getByText(
        `Você recebeu um convite para participar da comunidade ${secondCommunity.name}.`,
        { exact: true }
      )
    ).toBeVisible();

    const notificationLinks = recipientPage.getByRole('link', {
      name: 'Ver comunidade: Novo convite para comunidade'
    });

    await expect(notificationLinks).toHaveCount(2);

    const firstNotification = recipientPage.locator('li').filter({ hasText: firstCommunity.name });

    const secondNotification = recipientPage
      .locator('li')
      .filter({ hasText: secondCommunity.name });

    await expect(firstNotification).toHaveCount(1);
    await expect(secondNotification).toHaveCount(1);

    await firstNotification
      .getByRole('link', { name: 'Ver comunidade: Novo convite para comunidade' })
      .click();

    await expect(recipientPage).toHaveURL(new RegExp(`/communities/${firstCommunity.id}$`));

    await expect(recipientPage.getByText(firstCommunity.name, { exact: true })).toBeVisible();

    await recipientPage.goto('/notificacoes');

    const secondNotificationAfterNavigation = recipientPage
      .locator('li')
      .filter({ hasText: secondCommunity.name });

    await secondNotificationAfterNavigation
      .getByRole('link', { name: 'Ver comunidade: Novo convite para comunidade' })
      .click();

    await expect(recipientPage).toHaveURL(new RegExp(`/communities/${secondCommunity.id}$`));

    await expect(recipientPage.getByText(secondCommunity.name, { exact: true })).toBeVisible();

    await recipientPage.goto('/notificacoes');

    const firstNotificationAfterNavigation = recipientPage
      .locator('li')
      .filter({ hasText: firstCommunity.name });

    await firstNotificationAfterNavigation
      .getByRole('button', {
        name: 'Marcar como lida: Novo convite para comunidade'
      })
      .click();

    await expect(firstNotificationAfterNavigation.getByText('Lida')).toBeVisible();

    await recipientPage.getByRole('button', { name: 'Marcar todas como lidas' }).click();

    await expect(recipientPage.getByText('Lida', { exact: true })).toHaveCount(2);

    const notifications = await prisma.notification.findMany({
      where: {
        userId: recipientId
      },
      select: {
        title: true,
        readAt: true
      }
    });

    expect(notifications).toHaveLength(2);
    expect(notifications.every((notification) => notification.readAt !== null)).toBe(true);
  } finally {
    await recipientPage.close();
  }
});
