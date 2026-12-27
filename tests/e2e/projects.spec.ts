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

async function createCommunity(memberIds: string[]) {
  return prisma.community.create({
    data: {
      name: `E2E Projects ${randomUUID()}`,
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

test.describe('Projects E2E', () => {
  test('an active member creates a draft through the review wizard and edits it', async ({
    browser
  }) => {
    const member = await signInNewUser(browser);
    const community = await createCommunity([member.id]);

    await member.page.goto(`/communities/${community.id}/projects/new`);

    await expect(member.page.getByRole('heading', { name: 'Defina seu projeto' })).toBeVisible();

    await member.page.getByLabel('Título').fill('Projeto comunitário');
    await member.page.getByLabel('Descrição').fill('Descrição inicial do projeto.');

    await member.page.getByRole('button', { name: 'Revisar projeto' }).click();

    await expect(member.page.getByRole('heading', { name: 'Revise seu projeto' })).toBeVisible();

    await expect(member.page.getByText('Projeto comunitário')).toBeVisible();
    await expect(member.page.getByText('Descrição inicial do projeto.')).toBeVisible();

    // The project must not exist before the user confirms the review step.
    expect(
      await prisma.project.count({
        where: { communityId: community.id }
      })
    ).toBe(0);

    await member.page.getByRole('button', { name: '← Voltar e editar' }).click();

    await expect(member.page.getByRole('heading', { name: 'Defina seu projeto' })).toBeVisible();

    await expect(member.page.getByLabel('Título')).toHaveValue('Projeto comunitário');

    await member.page.getByRole('button', { name: 'Revisar projeto' }).click();

    await member.page.getByRole('button', { name: 'Confirmar e criar rascunho' }).click();

    await expect(member.page).toHaveURL(
      new RegExp(`/communities/${community.id}/projects/.+/edit$`)
    );

    const project = await prisma.project.findFirstOrThrow({
      where: {
        communityId: community.id,
        authorId: member.id
      }
    });

    expect(project).toMatchObject({
      title: 'Projeto comunitário',
      description: 'Descrição inicial do projeto.',
      status: 'DRAFT',
      communityId: community.id,
      authorId: member.id
    });

    await expect(member.page.getByRole('heading', { name: 'Editar projeto' })).toBeVisible();

    await member.page.getByLabel('Título').fill('Projeto atualizado');
    await member.page.getByLabel('Descrição').fill('Descrição atualizada.');

    await member.page.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(member.page.getByRole('status')).toContainText('Projeto atualizado');

    const updated = await prisma.project.findUniqueOrThrow({
      where: { id: project.id }
    });

    expect(updated).toMatchObject({
      title: 'Projeto atualizado',
      description: 'Descrição atualizada.',
      status: 'DRAFT'
    });

    // Return to the community and find the saved draft.
    await member.page.goto(`/communities/${community.id}`);

    await member.page.getByText('Rascunhos (1)').click();

    await expect(
      member.page.getByTestId('my-project-draft').getByText('Projeto atualizado')
    ).toBeVisible();

    await member.page.getByTestId('my-project-draft').click();

    await expect(member.page).toHaveURL(
      new RegExp(`/communities/${community.id}/projects/${project.id}/edit$`)
    );

    await expect(member.page.getByLabel('Título')).toHaveValue('Projeto atualizado');
  });

  test('keeps what is being typed while the page data refreshes', async ({ browser }) => {
    const member = await signInNewUser(browser);
    const community = await createCommunity([member.id]);
    const project = await prisma.project.create({
      data: {
        title: 'Título salvo',
        description: 'Descrição salva.',
        status: 'DRAFT',
        communityId: community.id,
        authorId: member.id
      }
    });

    await member.page.goto(`/communities/${community.id}/projects/${project.id}/edit`);
    await member.page.waitForLoadState('networkidle');

    await member.page.getByLabel('Título').fill('Título em edição');

    // The layout refreshes its data every 5 seconds (src/lib/live-data.ts).
    await member.page.waitForTimeout(6_000);

    await expect(member.page.getByLabel('Título')).toHaveValue('Título em edição');
  });

  test('a user who is not an active member cannot access project creation', async ({ browser }) => {
    const owner = await signInNewUser(browser);
    const outsider = await signInNewUser(browser);
    const community = await createCommunity([owner.id]);

    const response = await outsider.page.goto(`/communities/${community.id}/projects/new`);

    expect(response?.status()).toBe(403);

    expect(
      await prisma.project.count({
        where: { communityId: community.id }
      })
    ).toBe(0);
  });

  test('a user cannot edit another member project', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const outsider = await signInNewUser(browser);
    const community = await createCommunity([author.id]);

    const project = await prisma.project.create({
      data: {
        communityId: community.id,
        authorId: author.id,
        title: 'Projeto privado do autor',
        description: 'Descrição do projeto'
      }
    });

    const response = await outsider.page.goto(
      `/communities/${community.id}/projects/${project.id}/edit`
    );

    expect(response?.status()).toBe(403);

    const persisted = await prisma.project.findUniqueOrThrow({
      where: { id: project.id }
    });

    expect(persisted.title).toBe('Projeto privado do autor');
  });

  test('a member sees only their own drafts in the community', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const anotherMember = await signInNewUser(browser);
    const community = await createCommunity([author.id, anotherMember.id]);

    await prisma.project.createMany({
      data: [
        {
          communityId: community.id,
          authorId: author.id,
          title: 'Rascunho do autor',
          description: 'Descrição do autor'
        },
        {
          communityId: community.id,
          authorId: anotherMember.id,
          title: 'Rascunho de outro membro',
          description: 'Descrição de outro membro'
        }
      ]
    });

    await author.page.goto(`/communities/${community.id}`);

    await expect(author.page.getByTestId('my-projects')).toContainText('Rascunho do autor');

    await expect(author.page.getByTestId('my-projects')).not.toContainText(
      'Rascunho de outro membro'
    );
  });
});
