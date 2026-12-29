import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, registerUser, loginUser } from './helpers/auth';

const prisma = getPrisma();

async function createTestCommunity(joinPolicy: 'OPEN' | 'APPROVAL') {
  const owner = await prisma.user.create({
    data: {
      email: `owner-${randomUUID()}@example.com`,
      name: 'E2E Community Owner'
    },
    select: { id: true }
  });

  return prisma.community.create({
    data: {
      name: `E2E Community ${randomUUID()}`,
      visibility: 'PUBLIC',
      joinPolicy,
      memberships: {
        create: {
          userId: owner.id,
          role: 'OWNER',
          status: 'ACTIVE'
        }
      }
    },
    select: { id: true, name: true }
  });
}

test.describe('Community Join Requests E2E', () => {
  const requestOptions = {
    headers: {
      Origin: 'http://127.0.0.1:4173'
    }
  };

  test('allows an authenticated user to request access to an approval community', async ({
    page
  }) => {
    const user = createTestUser();
    const community = await createTestCommunity('APPROVAL');

    await registerUser(page, user);
    await loginUser(page, user);

    const response = await page.request.post(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(response.status()).toBe(201);

    const body = await response.json();
    expect(body.request.status).toBe('PENDING');

    const getResponse = await page.request.get(`/communities/${community.id}/join-request`);

    expect(getResponse.status()).toBe(200);

    const getBody = await getResponse.json();
    expect(getBody.request.status).toBe('PENDING');
  });

  test('rejects duplicate join requests', async ({ page }) => {
    const user = createTestUser();
    const community = await createTestCommunity('APPROVAL');

    await registerUser(page, user);
    await loginUser(page, user);

    const firstResponse = await page.request.post(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(firstResponse.status()).toBe(201);

    const secondResponse = await page.request.post(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(secondResponse.status()).toBe(409);

    const body = await secondResponse.json();
    expect(body.error).toBe('ALREADY_PENDING');
  });

  test('allows users to join open communities directly', async ({ page }) => {
    const user = createTestUser();
    const community = await createTestCommunity('OPEN');

    await registerUser(page, user);
    await loginUser(page, user);

    const response = await page.request.post(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(response.status()).toBe(201);

    const body = await response.json();
    expect(body.request.status).toBe('ACTIVE');

    const userRecord = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
      select: { id: true }
    });

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: userRecord.id,
          communityId: community.id
        }
      }
    });

    expect(membership?.status).toBe('ACTIVE');
    expect(membership?.role).toBe('MEMBER');
  });

  test('allows a user to cancel a pending join request', async ({ page }) => {
    const user = createTestUser();
    const community = await createTestCommunity('APPROVAL');

    await registerUser(page, user);
    await loginUser(page, user);

    const createResponse = await page.request.post(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(createResponse.status()).toBe(201);

    const deleteResponse = await page.request.delete(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(deleteResponse.status()).toBe(204);

    const getResponse = await page.request.get(`/communities/${community.id}/join-request`);

    expect(getResponse.status()).toBe(200);

    const body = await getResponse.json();
    expect(body.request).toBeNull();
  });

  test('rejects unauthenticated requests', async ({ page }) => {
    const community = await createTestCommunity('APPROVAL');

    const postResponse = await page.request.post(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(postResponse.status()).toBe(401);

    const getResponse = await page.request.get(`/communities/${community.id}/join-request`);

    expect(getResponse.status()).toBe(401);

    const deleteResponse = await page.request.delete(
      `/communities/${community.id}/join-request`,
      requestOptions
    );

    expect(deleteResponse.status()).toBe(401);
  });

  test('a visitor creates an account and comes back to join an open community', async ({
    page
  }) => {
    const user = createTestUser();
    const community = await createTestCommunity('OPEN');
    const address = `/communities/${community.id}`;

    await page.goto(address);
    await page.getByRole('link', { name: 'Participar da comunidade' }).click();

    await expect(page.getByTestId('registration-form')).toHaveAttribute('data-hydrated', 'true');
    await page.getByLabel('Nome (opcional)').fill(user.name);
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Senha').fill(user.password);
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await page.getByRole('main').getByRole('link', { name: 'Entrar' }).click();
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Senha').fill(user.password);
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(address);
    await page.getByRole('button', { name: 'Participar da comunidade' }).click();
    await expect(page.getByRole('textbox', { name: 'Mensagem' })).toBeVisible();
  });

  test('asks to join, cancels and asks again in an approval community', async ({ page }) => {
    const user = createTestUser();
    const community = await createTestCommunity('APPROVAL');

    await registerUser(page, user);
    await loginUser(page, user);
    await page.goto(`/communities/${community.id}`);

    const ask = page.getByRole('button', { name: 'Pedir para participar' });
    await ask.click();
    await expect(page.getByText('Pedido enviado')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar pedido' }).click();
    await ask.click();
    await expect(page.getByText('Pedido enviado')).toBeVisible();
  });

  test('accepts an invitation to a private community on its page', async ({ page }) => {
    const user = createTestUser();
    const community = await createTestCommunity('APPROVAL');

    await registerUser(page, user);
    await loginUser(page, user);

    const { id: invitedUserId } = await prisma.user.findUniqueOrThrow({
      where: { email: user.email }
    });
    const owner = await prisma.communityMembership.findFirstOrThrow({
      where: { communityId: community.id, role: 'OWNER' }
    });
    await prisma.community.update({
      where: { id: community.id },
      data: { visibility: 'PRIVATE' }
    });
    await prisma.communityInvitation.create({
      data: {
        communityId: community.id,
        invitedUserId,
        invitedById: owner.userId,
        expiresAt: new Date(Date.now() + 60_000)
      }
    });

    await page.goto(`/communities/${community.id}`);
    await page.getByRole('button', { name: 'Aceitar convite' }).click();
    await expect(page.getByRole('textbox', { name: 'Mensagem' })).toBeVisible();
  });
});
