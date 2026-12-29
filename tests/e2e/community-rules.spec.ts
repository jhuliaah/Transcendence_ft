import { test, expect } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

test.describe('Community rules E2E', () => {
  test('the rules chosen at creation are shown and can be changed by voting', async ({ page }) => {
    const user = createTestUser();
    await registerUser(page, user);
    await loginUser(page, user);

    await page.goto('/communities/new');
    await page.getByLabel('Nome da comunidade').fill(`Regras ${Date.now()}`);
    await page.getByLabel('Quórum (%)').fill('60');
    await page.getByLabel('Outras regras (opcional)').fill('Sem spam.');
    await page.getByRole('button', { name: 'Criar comunidade' }).click();

    await expect(page).toHaveURL(/\/communities\/[^/]+$/);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Sobre a comunidade' }).click();

    const rules = page.getByRole('region', { name: 'Regras das votações' });
    await expect(rules).toContainText('60% de quem pode votar');
    await expect(rules).toContainText('Sem spam.');

    await rules.getByRole('link', { name: 'Propor mudança' }).click();
    await expect(page.getByRole('heading', { name: 'Propor mudança nas regras' })).toBeVisible();
    await expect(page.getByLabel('Quórum (%)')).toHaveValue('60');

    // The same rules as now are refused.
    await page.getByLabel('Por que mudar').fill('Teste.');
    await page.getByRole('button', { name: 'Abrir votação' }).click();
    await expect(page.getByText('As regras propostas são iguais às de agora.')).toBeVisible();

    await page.getByLabel('Por que mudar').fill('Votações mais curtas.');
    await page.getByLabel('Duração da votação (dias)').fill('3');
    await page.getByRole('button', { name: 'Abrir votação' }).click();

    await expect(page).toHaveURL(/\/communities\/[^/]+$/);
    const card = page.locator('article', { hasText: 'Mudança nas regras' }).first();
    await expect(card).toBeVisible();
    await card.getByText('Ler a mudança').click();
    await expect(card.getByTestId('rules-change')).toContainText('Duração: 7 dias → 3 dias');

    // Alone in the community, the owner's Yes approves it at once.
    await card.locator('label', { hasText: 'Sim' }).click();
    await card.getByRole('button', { name: 'Enviar voto' }).click();
    await expect(card.getByTestId('proposal-status')).toContainText('Aprovad');

    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Sobre a comunidade' }).click();
    await expect(page.getByRole('region', { name: 'Regras das votações' })).toContainText('3 dias');

    const community = await prisma.community.findFirstOrThrow({
      where: { memberships: { some: { user: { email: user.email } } } },
      select: { id: true }
    });
    expect(await prisma.event.count({ where: { communityId: community.id, kind: 4100 } })).toBe(2);
  });
});
