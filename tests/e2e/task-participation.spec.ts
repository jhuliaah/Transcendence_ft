import { randomUUID } from 'node:crypto';
import { test, expect, type Browser } from '@playwright/test';

import { getPrisma } from '../../src/lib/server/db';
import { createTestUser, loginUser, registerUser } from './helpers/auth';

const prisma = getPrisma();

async function signInNewUser(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = createTestUser();

  await registerUser(page, user);
  await loginUser(page, user);

  const record = await prisma.user.update({
    where: { email: user.email },
    data: { name },
    select: { id: true }
  });

  return { page, id: record.id };
}

// An approved project with one task of one place: the voting that leads here has its own tests.
async function createApprovedProject(authorId: string, memberId: string) {
  const community = await prisma.community.create({
    data: {
      name: `E2E Tarefas ${randomUUID()}`,
      visibility: 'PUBLIC',
      memberships: {
        create: [authorId, memberId].map((userId) => ({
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
      title: 'Horta comunitária',
      description: 'Plantar na praça.',
      status: 'APPROVED',
      communityShare: 20,
      tasks: {
        create: {
          title: 'Regar as plantas',
          description: 'Toda manhã.',
          stack: '',
          capacity: 1,
          percent: 80
        }
      }
    },
    select: { id: true }
  });

  return `/communities/${community.id}/projects/${project.id}`;
}

test.describe('Task participation E2E', () => {
  test('a member asks to take part, the author accepts, and the member leaves', async ({
    browser
  }) => {
    const author = await signInNewUser(browser, 'Autora');
    const member = await signInNewUser(browser, 'Bia');
    const url = await createApprovedProject(author.id, member.id);

    // The author starts the execution.
    await author.page.goto(url);
    await expect(author.page.getByTestId('project-status')).toHaveText('Aprovado');
    await author.page.getByRole('button', { name: 'Começar execução' }).click();
    await expect(author.page.getByTestId('project-status')).toHaveText('Em execução');

    // The member asks for the only place.
    await member.page.goto(url);
    const memberTask = member.page.getByTestId('task');
    await expect(memberTask.getByTestId('task-places')).toHaveText('0 de 1 vaga ocupada');
    await memberTask.getByRole('button', { name: 'Participar' }).click();
    await expect(memberTask).toContainText('Seu pedido espera a resposta de Autora.');

    // The author answers.
    await author.page.reload();
    await author.page.getByRole('button', { name: 'Aceitar Bia' }).click();
    const authorTask = author.page.getByTestId('task');
    await expect(
      authorTask.getByRole('list', { name: 'Participantes de Regar as plantas' })
    ).toContainText('Bia');
    await expect(authorTask.getByTestId('task-places')).toHaveText('1 de 1 vaga ocupada');

    // Full: the author can no longer ask for the task.
    await expect(authorTask).toContainText('Sem vagas.');

    // The member leaves without asking anyone, and the place is free again.
    await member.page.reload();
    await expect(memberTask).toContainText('Você participa desta tarefa.');
    await memberTask.getByRole('button', { name: 'Sair da tarefa' }).click();
    await expect(memberTask.getByRole('button', { name: 'Participar' })).toBeVisible();
    await expect(memberTask.getByTestId('task-places')).toHaveText('0 de 1 vaga ocupada');
  });
});
