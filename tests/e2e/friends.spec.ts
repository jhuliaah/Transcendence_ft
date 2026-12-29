import { randomUUID } from 'node:crypto';
import { test, expect, type Browser } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

async function signInNewUser(browser: Browser, firstName: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  // A unique name, so each person is found by name in the other's lists.
  const user = { ...createTestUser(), name: `${firstName} ${randomUUID().slice(0, 8)}` };

  await registerUser(page, user);
  await loginUser(page, user);

  const record = await prisma.user.findUniqueOrThrow({
    where: { email: user.email },
    select: { id: true }
  });

  return { page, id: record.id, name: user.name };
}

test.describe('Friends E2E', () => {
  test('one person asks, the other accepts from the profile page, and both see each other', async ({
    browser
  }) => {
    const ana = await signInNewUser(browser, 'Ana');
    const beto = await signInNewUser(browser, 'Beto');

    await ana.page.goto(`/perfil/${beto.id}`);
    await ana.page.getByRole('button', { name: 'Adicionar amigo' }).click();
    await expect(ana.page.getByText('Pedido enviado')).toBeVisible();

    // Beto sees the request on his own profile and accepts it there.
    await beto.page.goto('/perfil');
    await expect(beto.page.getByRole('heading', { name: 'Pedidos de amizade (1)' })).toBeVisible();
    await beto.page.getByRole('button', { name: `Aceitar pedido de ${ana.name}` }).click();

    await expect(
      beto.page.getByRole('region', { name: 'Amigos', exact: true }).getByRole('link')
    ).toBeVisible();
    await expect(beto.page.getByRole('link', { name: ana.name })).toBeVisible();
    await expect(beto.page.getByRole('heading', { name: /Pedidos de amizade/ })).toHaveCount(0);

    await ana.page.goto('/perfil');
    await expect(ana.page.getByRole('link', { name: beto.name })).toBeVisible();

    // Ana was notified of the acceptance, with a link to Beto's profile.
    await ana.page.goto('/notificacoes');
    await expect(
      ana.page.getByRole('link', { name: 'Ver perfil: Pedido de amizade aceito' })
    ).toHaveAttribute('href', `/perfil/${beto.id}`);
  });

  test('a crossed request shows accept instead of add, and removing ends it for both', async ({
    browser
  }) => {
    const ana = await signInNewUser(browser, 'Ana');
    const beto = await signInNewUser(browser, 'Beto');

    await beto.page.goto(`/perfil/${ana.id}`);
    await beto.page.getByRole('button', { name: 'Adicionar amigo' }).click();
    await expect(beto.page.getByText('Pedido enviado')).toBeVisible();

    await ana.page.goto(`/perfil/${beto.id}`);
    await expect(ana.page.getByRole('button', { name: 'Adicionar amigo' })).toHaveCount(0);
    await ana.page.getByRole('button', { name: 'Aceitar' }).click();
    await expect(ana.page.getByText('Amigos', { exact: true })).toBeVisible();

    await ana.page.getByRole('button', { name: 'Remover amigo' }).click();
    await expect(ana.page.getByRole('button', { name: 'Adicionar amigo' })).toBeVisible();

    await beto.page.goto('/perfil');
    await expect(beto.page.getByText('Nenhum amigo ainda.')).toBeVisible();
  });

  test('a stale page gets a message instead of acting twice', async ({ browser }) => {
    const ana = await signInNewUser(browser, 'Ana');
    const beto = await signInNewUser(browser, 'Beto');

    await ana.page.goto(`/perfil/${beto.id}`);
    await ana.page.getByRole('button', { name: 'Adicionar amigo' }).click();
    await expect(ana.page.getByText('Pedido enviado')).toBeVisible();

    // Beto opened Ana's profile, then Ana cancels before he answers.
    await beto.page.goto(`/perfil/${ana.id}`);
    await ana.page.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(ana.page.getByRole('button', { name: 'Adicionar amigo' })).toBeVisible();

    await beto.page.getByRole('button', { name: 'Aceitar' }).click();
    await expect(beto.page.getByText('Esta ação não está mais disponível')).toBeVisible();
    await expect(beto.page.getByRole('button', { name: 'Adicionar amigo' })).toBeVisible();
  });

  test('my own profile page shows no friendship button', async ({ browser }) => {
    const ana = await signInNewUser(browser, 'Ana');

    await ana.page.goto(`/perfil/${ana.id}`);
    await expect(ana.page.getByRole('link', { name: /Este é você/ })).toBeVisible();
    await expect(ana.page.getByRole('button', { name: 'Adicionar amigo' })).toHaveCount(0);
  });
});
