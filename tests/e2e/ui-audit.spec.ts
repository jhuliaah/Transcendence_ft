import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

const viewports = [
  { name: 'mobile', width: 360, height: 740 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 }
];

const publicPages = ['/', '/login', '/cadastro', '/privacidade', '/termos', '/design'];

type Problem = { path: string; problem: string };

async function auditPage(page: Page, path: string, problems: Problem[]) {
  const messages: string[] = [];
  const onConsole = (message: { type(): string; text(): string }) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      messages.push(`${message.type()}: ${message.text()}`);
    }
  };
  const onPageError = (error: Error) => messages.push(`pageerror: ${error.message}`);

  page.on('console', onConsole);
  page.on('pageerror', onPageError);

  const response = await page.goto(path, { waitUntil: 'networkidle' });

  page.off('console', onConsole);
  page.off('pageerror', onPageError);

  if (!response || response.status() >= 400) {
    problems.push({ path, problem: `status ${response?.status()}` });
  }

  for (const message of messages) problems.push({ path, problem: message });

  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    title: document.title.trim()
  }));

  if (layout.scrollWidth > layout.clientWidth) {
    problems.push({
      path,
      problem: `horizontal overflow: ${layout.scrollWidth}px > ${layout.clientWidth}px`
    });
  }

  if (!layout.title) problems.push({ path, problem: 'empty <title>' });

  const mains = await page.getByRole('main').count();
  if (mains !== 1) problems.push({ path, problem: `${mains} main landmarks` });
}

async function createOtherUser() {
  const user = createTestUser();

  return prisma.user.create({
    data: { email: user.email, name: user.name },
    select: { id: true }
  });
}

test.describe('UI audit E2E', () => {
  for (const viewport of viewports) {
    test(`public pages have no console errors, overflow or missing landmarks on ${viewport.name}`, async ({
      page
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      const problems: Problem[] = [];
      for (const path of publicPages) await auditPage(page, path, problems);

      expect(problems).toEqual([]);
    });

    test(`member pages have no console errors, overflow or missing landmarks on ${viewport.name}`, async ({
      page
    }) => {
      const member = createTestUser();
      await registerUser(page, member);
      await loginUser(page, member);

      const { id: memberId } = await prisma.user.findUniqueOrThrow({
        where: { email: member.email },
        select: { id: true }
      });

      const neighbor = await createOtherUser();
      const friend = await createOtherUser();

      const community = await prisma.community.create({
        data: {
          name: `E2E UI audit ${randomUUID()}`,
          description: 'Comunidade usada na auditoria de interface.',
          visibility: 'PUBLIC',
          memberships: {
            create: [
              { userId: memberId, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
              { userId: neighbor.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() }
            ]
          }
        },
        select: { id: true }
      });

      const project = await prisma.project.create({
        data: {
          communityId: community.id,
          authorId: memberId,
          title: 'Projeto da auditoria',
          description: 'Rascunho usado para abrir as telas de projeto.'
        },
        select: { id: true }
      });

      const running = await prisma.project.create({
        data: {
          communityId: community.id,
          authorId: memberId,
          title: 'Projeto em execução da auditoria',
          description: 'Projeto usado para abrir a tela de participação.',
          status: 'EXECUTION',
          tasks: {
            create: {
              title: 'Tarefa',
              description: 'Trabalho',
              stack: 'Node',
              capacity: 2,
              percent: 100
            }
          }
        },
        select: { id: true }
      });

      const [userAId, userBId] = [memberId, friend.id].sort();
      await prisma.friendship.create({
        data: { userAId, userBId, requesterId: friend.id }
      });

      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      const memberPages = [
        '/',
        '/communities',
        '/communities/new',
        `/communities/${community.id}`,
        `/communities/${community.id}/settings`,
        `/communities/${community.id}/regras`,
        `/communities/${community.id}/eventos`,
        `/communities/${community.id}/projects/${running.id}`,
        `/communities/${community.id}/projects/new`,
        `/communities/${community.id}/projects/${project.id}/edit`,
        `/communities/${community.id}/projects/${project.id}/tasks`,
        '/notificacoes',
        '/perfil',
        '/perfil/editar',
        '/perfil/dados',
        `/perfil/${friend.id}`
      ];

      const problems: Problem[] = [];
      for (const path of memberPages) await auditPage(page, path, problems);

      expect(problems).toEqual([]);
    });
  }

  test('an error page keeps the title, the main landmark and a way back home', async ({ page }) => {
    const response = await page.goto('/communities/does-not-exist');

    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(/Arenium/);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voltar para o início' })).toHaveAttribute(
      'href',
      '/'
    );
  });
});
