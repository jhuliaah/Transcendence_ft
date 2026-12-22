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

// Three members. With 50% quorum and 50% approval, two Yes close the voting as approved.
async function openVoting(authorId: string, memberIds: string[]) {
  const community = await prisma.community.create({
    data: {
      name: `E2E Voting ${randomUUID()}`,
      visibility: 'PUBLIC',
      memberships: {
        create: [authorId, ...memberIds].map((userId) => ({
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
      title: 'Projeto em votação E2E',
      description: 'Descrição pronta para votar.'
    },
    select: { id: true }
  });

  await prisma.projectTask.create({
    data: {
      projectId: project.id,
      title: 'Tarefa única',
      description: 'Descrição da tarefa.',
      stack: 'Node',
      capacity: 2,
      percent: 100
    }
  });

  return { communityId: community.id, projectId: project.id };
}

test.describe('Voting E2E', () => {
  test('members vote on a proposal in the conversation until it is approved', async ({
    browser
  }) => {
    const author = await signInNewUser(browser);
    const first = await signInNewUser(browser);
    const second = await signInNewUser(browser);
    const { communityId, projectId } = await openVoting(author.id, [first.id, second.id]);

    // The second member has the conversation open when the project is submitted.
    await second.page.goto(`/communities/${communityId}`);
    await expect(second.page.getByTestId('chat-status')).toHaveAttribute('data-status', 'live');

    await author.page.goto(`/communities/${communityId}/projects/${projectId}/edit`);
    await author.page.getByRole('button', { name: 'Submeter à votação' }).click();
    await expect(author.page).toHaveURL(new RegExp(`/communities/${communityId}$`));

    // The card shows up live, without reloading.
    const secondCard = second.page.getByTestId('proposal-card');
    await expect(secondCard).toContainText('Projeto em votação E2E');
    await expect(secondCard.getByTestId('proposal-status')).toHaveText('Em votação');

    // A No needs a comment before it can be sent.
    await first.page.goto(`/communities/${communityId}`);
    const firstCard = first.page.getByTestId('proposal-card');
    await expect(firstCard).toBeVisible();
    await firstCard.getByText('Não', { exact: true }).click();
    await expect(firstCard.getByRole('button', { name: 'Enviar voto' })).toBeDisabled();
    await firstCard.getByText('Sim', { exact: true }).click();
    await expect(firstCard.getByLabel(/Comentário/)).toHaveCount(0);

    await firstCard.getByRole('button', { name: 'Enviar voto' }).click();
    await expect(firstCard.getByTestId('my-vote')).toContainText('Seu voto: Sim');
    await expect(firstCard.getByRole('button', { name: 'Enviar voto' })).toHaveCount(0);

    // The vote reaches the other open conversation.
    await expect(secondCard.getByTestId('proposal-turnout')).toContainText('1 Sim');

    // The second Yes closes the voting and everyone sees the result.
    await secondCard.getByText('Sim', { exact: true }).click();
    await secondCard.getByRole('button', { name: 'Enviar voto' }).click();

    await expect(second.page.getByTestId('vote-result')).toContainText('foi aprovado');
    await expect(first.page.getByTestId('vote-result')).toContainText('foi aprovado');
    await expect(secondCard.getByTestId('proposal-status')).toHaveText('Aprovado');

    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    expect(project.status).toBe('APPROVED');
    expect(await prisma.vote.count({ where: { voter: { proposal: { projectId } } } })).toBe(2);
  });

  test('a No is sent with its objection and the comment is public', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const first = await signInNewUser(browser);
    const second = await signInNewUser(browser);
    const { communityId, projectId } = await openVoting(author.id, [first.id, second.id]);

    await author.page.goto(`/communities/${communityId}/projects/${projectId}/edit`);
    await author.page.getByRole('button', { name: 'Submeter à votação' }).click();
    await expect(author.page).toHaveURL(new RegExp(`/communities/${communityId}$`));

    await first.page.goto(`/communities/${communityId}`);
    const card = first.page.getByTestId('proposal-card');
    await card.getByText('Não', { exact: true }).click();
    await card.getByLabel(/Comentário/).fill('Falta detalhar o prazo.');
    await card.getByRole('button', { name: 'Enviar voto' }).click();

    await expect(card.getByTestId('my-vote')).toContainText('Seu voto: Não');

    await author.page.reload();
    await author.page.getByTestId('proposal-card').getByText('Ver os votos').click();
    await expect(author.page.getByTestId('vote-list')).toContainText('Falta detalhar o prazo.');
    // The author votes like anyone else: no vote of their own yet, and they may still vote.
    await expect(author.page.getByRole('button', { name: 'Enviar voto' })).toHaveCount(0);
    await expect(author.page.getByText('Sim', { exact: true })).toBeVisible();
  });

  test('a member replies to the proposal and the message quotes it', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const first = await signInNewUser(browser);
    const second = await signInNewUser(browser);
    const { communityId, projectId } = await openVoting(author.id, [first.id, second.id]);

    await author.page.goto(`/communities/${communityId}/projects/${projectId}/edit`);
    await author.page.getByRole('button', { name: 'Submeter à votação' }).click();
    await expect(author.page).toHaveURL(new RegExp(`/communities/${communityId}$`));

    await first.page.goto(`/communities/${communityId}`);
    await expect(first.page.getByTestId('chat-status')).toHaveAttribute('data-status', 'live');

    // The open voting is pinned above the messages.
    const pinned = first.page.getByTestId('open-votings');
    await expect(pinned.getByTestId('proposal-card')).toBeVisible();

    await pinned.getByTestId('reply-to-proposal').click();
    await expect(first.page.getByTestId('reply-banner')).toContainText('Projeto em votação E2E');
    await first.page.getByLabel('Mensagem').fill('Tenho uma dúvida sobre o prazo.');
    await first.page.getByRole('button', { name: 'Enviar' }).click();

    await expect(first.page.getByTestId('reply-quote')).toContainText('Projeto em votação E2E');
    await expect(first.page.getByTestId('reply-banner')).toHaveCount(0);
  });

  test('the bars follow the votes and keep quorum apart from approval', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const first = await signInNewUser(browser);
    const second = await signInNewUser(browser);
    const { communityId, projectId } = await openVoting(author.id, [first.id, second.id]);

    await author.page.goto(`/communities/${communityId}/projects/${projectId}/edit`);
    await author.page.getByRole('button', { name: 'Submeter à votação' }).click();
    await expect(author.page).toHaveURL(new RegExp(`/communities/${communityId}$`));
    await first.page.goto(`/communities/${communityId}`);

    const watched = author.page.getByTestId('proposal-card');
    await expect(watched.getByTestId('quorum-status')).toContainText('Faltam 2 votos');
    await expect(watched.getByTestId('no-votes')).toBeVisible();

    const card = first.page.getByTestId('proposal-card');
    await card.getByText('Sim', { exact: true }).click();
    await card.getByRole('button', { name: 'Enviar voto' }).click();

    await expect(watched.getByTestId('quorum-status')).toContainText('1 de 2 necessários');
    await expect(watched.getByRole('progressbar', { name: 'Votos Sim' })).toHaveAttribute(
      'aria-valuenow',
      '100'
    );
    await expect(watched.getByTestId('proposal-status')).toHaveText('Em votação');
  });
});
