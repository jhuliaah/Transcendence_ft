import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

test.describe('Public community names E2E', () => {
  test('a public community cannot take the name of another public one', async ({ page }) => {
    const name = `E2E Nome Único ${randomUUID().slice(0, 8)}`;
    await prisma.community.create({ data: { name, visibility: 'PUBLIC', joinPolicy: 'OPEN' } });

    const user = createTestUser();
    await registerUser(page, user);
    await loginUser(page, user);

    await page.goto('/communities/new');
    await page.getByLabel('Nome da comunidade').fill(name.toUpperCase());
    await page.getByRole('button', { name: 'Criar comunidade' }).click();

    await expect(page.getByText('Já existe uma comunidade pública com esse nome.')).toBeVisible();
    await expect(page.getByLabel('Nome da comunidade')).toHaveValue(name.toUpperCase());

    await page.getByLabel('Quem pode ver').selectOption('PRIVATE');
    await page.getByRole('button', { name: 'Criar comunidade' }).click();

    await expect(page.getByRole('heading', { level: 1, name: name.toUpperCase() })).toBeVisible();
  });
});
