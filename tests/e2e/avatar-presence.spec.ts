import { randomUUID } from 'node:crypto';
import { test, expect, type Browser } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

// A 1x1 PNG.
const PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64'
);

async function signInNewUser(browser: Browser, firstName: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = { ...createTestUser(), name: `${firstName} ${randomUUID().slice(0, 8)}` };

  await registerUser(page, user);
  await loginUser(page, user);

  const { id } = await prisma.user.findUniqueOrThrow({
    where: { email: user.email },
    select: { id: true }
  });

  return { context, page, id, name: user.name };
}

test('a person sends a photo, which shows on the profile, and removes it', async ({ browser }) => {
  const ana = await signInNewUser(browser, 'Ana');
  const header = ana.page.getByRole('navigation', { name: 'Principal' }).locator('img');

  await ana.page.goto('/perfil/editar');
  await ana.page.getByLabel('Escolher imagem').setInputFiles({
    name: 'eu.png',
    mimeType: 'image/png',
    buffer: PHOTO
  });
  await ana.page.getByRole('button', { name: 'Enviar foto' }).click();

  await expect(header).toHaveAttribute('src', new RegExp(`^/avatars/${ana.id}`));
  const response = await ana.page.request.get((await header.getAttribute('src'))!);
  expect(response.headers()['content-type']).toBe('image/png');

  await ana.page.getByRole('button', { name: 'Remover foto' }).click();
  await expect(header).toHaveCount(0);
});

test('a file that is not an image is refused', async ({ browser }) => {
  const ana = await signInNewUser(browser, 'Ana');

  await ana.page.goto('/perfil/editar');
  await ana.page.getByLabel('Escolher imagem').setInputFiles({
    name: 'falsa.png',
    mimeType: 'image/png',
    buffer: Buffer.from('<svg/>')
  });
  await ana.page.getByRole('button', { name: 'Enviar foto' }).click();

  await expect(ana.page.getByRole('alert')).toContainText('PNG, JPEG ou WebP');
});

test('friends see each other go online and offline without reloading', async ({ browser }) => {
  const ana = await signInNewUser(browser, 'Ana');
  const beto = await signInNewUser(browser, 'Beto');

  await ana.page.goto(`/perfil/${beto.id}`);
  await ana.page.getByRole('button', { name: 'Adicionar amigo' }).click();
  await expect(ana.page.getByText('Pedido enviado')).toBeVisible();
  // Not friends yet: no status at all.
  await expect(ana.page.getByText(/^(Online|Offline)$/)).toHaveCount(0);

  await beto.page.goto('/perfil');
  await beto.page.getByRole('button', { name: `Aceitar pedido de ${ana.name}` }).click();
  await expect(beto.page.getByText('Online', { exact: true })).toBeVisible();

  await ana.page.goto('/perfil');
  await expect(ana.page.getByText('Online', { exact: true })).toBeVisible();

  await beto.context.close();
  await expect(ana.page.getByText('Offline', { exact: true })).toBeVisible();
});
