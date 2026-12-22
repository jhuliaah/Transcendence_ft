import { randomUUID } from 'node:crypto';
import { test, expect, type Browser } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

async function signInNewUser(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = createTestUser();

  await registerUser(page, user);
  await loginUser(page, user);

  const record = await prisma.user.findUniqueOrThrow({
    where: { email: user.email },
    select: { id: true }
  });

  return { page, id: record.id };
}

async function createCommunityWithDraft(authorId: string, otherMemberId: string) {
  const community = await prisma.community.create({
    data: {
      name: `E2E Lifecycle ${randomUUID()}`,
      visibility: 'PUBLIC',
      memberships: {
        create: [authorId, otherMemberId].map((userId) => ({
          userId,
          role: 'MEMBER' as const,
          status: 'ACTIVE' as const,
          joinedAt: new Date()
        }))
      }
    },
    select: { id: true }
  });

  const project = await prisma.project.create({
    data: {
      communityId: community.id,
      authorId,
      title: 'Projeto para votação',
      description: 'Descrição pronta para submeter.'
    },
    select: { id: true }
  });

  // A submittable project has tasks adding up to 100%.
  await prisma.projectTask.createMany({
    data: [60, 40].map((percent) => ({
      projectId: project.id,
      title: `Tarefa ${percent}`,
      description: 'Descrição da tarefa.',
      stack: 'Node',
      capacity: 2,
      percent
    }))
  });

  return { communityId: community.id, projectId: project.id };
}

test.describe('Project lifecycle E2E', () => {
  test('the author submits a draft to a vote and it can no longer be edited', async ({
    browser
  }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createCommunityWithDraft(author.id, other.id);

    await author.page.goto(`/communities/${communityId}/projects/${projectId}/edit`);

    await expect(author.page.getByRole('heading', { name: 'Submeter à votação' })).toBeVisible();

    await author.page.getByRole('button', { name: 'Submeter à votação' }).click();

    await expect(author.page).toHaveURL(new RegExp(`/communities/${communityId}$`));

    const submitted = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(submitted.status).toBe('VOTING');

    // After the submission the edit page is closed, even for the author.
    const response = await author.page.goto(
      `/communities/${communityId}/projects/${projectId}/edit`
    );
    expect(response?.status()).toBe(409);
  });

  test('another member cannot submit the project of someone else', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createCommunityWithDraft(author.id, other.id);

    // The page is only for the author, so the other member posts the form from the browser.
    await other.page.goto(`/communities/${communityId}`);
    const status = await other.page.evaluate(async (url) => {
      const response = await fetch(url, { method: 'POST', body: new URLSearchParams() });
      return response.status;
    }, `/communities/${communityId}/projects/${projectId}/submit`);

    expect([403, 404]).toContain(status);

    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(project.status).toBe('DRAFT');
  });
});
