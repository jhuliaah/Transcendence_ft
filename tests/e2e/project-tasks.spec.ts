import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type Page } from '@playwright/test';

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

async function createDraft(authorId: string, otherMemberId: string) {
  const community = await prisma.community.create({
    data: {
      name: `E2E Tasks ${randomUUID()}`,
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
      title: 'Projeto com tarefas',
      description: 'Descrição do projeto.'
    },
    select: { id: true }
  });

  return { communityId: community.id, projectId: project.id };
}

async function fillTask(
  page: Page,
  scope: ReturnType<Page['locator']>,
  task: { title: string; capacity: string; percent: string }
) {
  await scope.getByLabel('Título da tarefa').fill(task.title);
  await scope.getByLabel('Descrição').fill('Descrição da tarefa.');
  await scope.getByLabel('Stack').fill('Node, PostgreSQL');
  await scope.getByLabel('Capacidade máxima').fill(task.capacity);
  await scope.getByLabel('Percentual (%)').fill(task.percent);
}

test.describe('Project tasks E2E', () => {
  test('the author distributes 100% across tasks and only then can submit', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createDraft(author.id, other.id);
    const page = author.page;

    await page.goto(`/communities/${communityId}/projects/${projectId}/edit`);

    // Without tasks the submission is blocked and the page says why.
    await expect(page.getByText('Adicione pelo menos uma tarefa.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submeter à votação' })).toBeDisabled();

    await page.getByRole('link', { name: 'Gerenciar tarefas' }).click();
    await expect(page.getByRole('heading', { name: 'Tarefas e percentuais' })).toBeVisible();

    const addForm = page.locator('form[action="?/add"]');

    await fillTask(page, addForm, { title: 'Backend', capacity: '3', percent: '70' });
    await addForm.getByRole('button', { name: 'Adicionar tarefa' }).click();

    await expect(page.getByTestId('task-item')).toHaveCount(1);
    await expect(page.getByTestId('task-total')).toContainText('70% de 100%');
    await expect(page.getByTestId('task-total')).toContainText('Faltam 30%');

    await fillTask(page, addForm, { title: 'Frontend', capacity: '2', percent: '30' });
    await addForm.getByRole('button', { name: 'Adicionar tarefa' }).click();

    await expect(page.getByTestId('task-item')).toHaveCount(2);
    await expect(page.getByTestId('task-total')).toContainText('100% de 100%');
    await expect(page.getByTestId('task-total')).toContainText('A distribuição está completa');

    expect(await prisma.projectTask.count({ where: { projectId } })).toBe(2);

    // Editing a task changes the total.
    await page.getByTestId('task-item').first().getByText('Editar tarefa').click();
    const editForm = page.locator('form[action="?/update"]').first();
    await editForm.getByLabel('Percentual (%)').fill('60');
    await editForm.getByRole('button', { name: 'Salvar tarefa' }).click();

    await expect(page.getByTestId('task-total')).toContainText('90% de 100%');

    // Back on the project the submission is still blocked.
    await page.getByRole('link', { name: '← Voltar para o projeto' }).click();
    await expect(page.getByText('agora somam 90%')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submeter à votação' })).toBeDisabled();

    // Fixing the total releases it.
    await page.getByRole('link', { name: 'Gerenciar tarefas' }).click();
    await page.getByTestId('task-item').nth(1).getByText('Editar tarefa').click();
    const secondForm = page.locator('form[action="?/update"]').nth(1);
    await secondForm.getByLabel('Percentual (%)').fill('40');
    await secondForm.getByRole('button', { name: 'Salvar tarefa' }).click();
    await expect(page.getByTestId('task-total')).toContainText('100% de 100%');

    await page.getByRole('link', { name: '← Voltar para o projeto' }).click();
    const submit = page.getByRole('button', { name: 'Submeter à votação' });
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page).toHaveURL(new RegExp(`/communities/${communityId}$`));
    expect((await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).status).toBe(
      'VOTING'
    );

    // After the submission the tasks are closed.
    const response = await page.goto(`/communities/${communityId}/projects/${projectId}/tasks`);
    expect(response?.status()).toBe(409);
  });

  test('does not say the project is ready when the community has 100% and there are no tasks', async ({
    browser
  }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createDraft(author.id, other.id);
    const page = author.page;

    await page.goto(`/communities/${communityId}/projects/${projectId}/tasks`);

    const share = page.getByTestId('community-share');
    await share.getByLabel('Percentual da comunidade (%)').fill('100');
    await share.getByRole('button', { name: 'Salvar parte da comunidade' }).click();

    const total = page.getByTestId('task-total');
    await expect(total).toContainText('100% de 100%');
    await expect(total).not.toContainText('já pode ser submetido');
    await expect(page.getByTestId('distribution-problems')).toContainText(
      'Adicione pelo menos uma tarefa.'
    );
  });

  test('the author can remove a task', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createDraft(author.id, other.id);
    await prisma.projectTask.create({
      data: {
        projectId,
        title: 'Para remover',
        description: 'Descrição.',
        stack: 'Node',
        capacity: 1,
        percent: 100
      }
    });

    await author.page.goto(`/communities/${communityId}/projects/${projectId}/tasks`);
    await expect(author.page.getByTestId('task-item')).toHaveCount(1);

    await author.page.getByText('Editar tarefa').click();
    await author.page.getByRole('button', { name: 'Remover tarefa' }).click();

    await expect(author.page.getByTestId('task-item')).toHaveCount(0);
    await expect(author.page.getByTestId('task-total')).toContainText('0% de 100%');
    expect(await prisma.projectTask.count({ where: { projectId } })).toBe(0);
  });

  test('invalid values are refused with messages next to the fields', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createDraft(author.id, other.id);
    const page = author.page;

    await page.goto(`/communities/${communityId}/projects/${projectId}/tasks`);

    const addForm = page.locator('form[action="?/add"]');

    // The browser blocks a value outside the limits before the form leaves the page.
    await fillTask(page, addForm, { title: 'Backend', capacity: '0', percent: '150' });
    const capacity = addForm.getByLabel('Capacidade máxima');
    expect(await capacity.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(false);

    // The server refuses the same values when the browser check is skipped.
    await addForm.evaluate((form: HTMLFormElement) => {
      form.noValidate = true;
      form.requestSubmit();
    });

    await expect(page.getByText('Percent must be at most 100')).toBeVisible();
    await expect(page.getByText('Capacity must be at least 1')).toBeVisible();
    expect(await prisma.projectTask.count({ where: { projectId } })).toBe(0);
  });

  test('another member cannot open or change the tasks of someone else', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createDraft(author.id, other.id);

    const response = await other.page.goto(
      `/communities/${communityId}/projects/${projectId}/tasks`
    );
    expect(response?.status()).toBe(403);

    // Posting the form directly from the browser is refused too.
    await other.page.goto(`/communities/${communityId}`);
    const status = await other.page.evaluate(async (url) => {
      const response = await fetch(url, {
        method: 'POST',
        body: new URLSearchParams({
          title: 'Intruso',
          description: 'Não deveria entrar.',
          stack: 'Node',
          capacity: '1',
          percent: '100'
        }),
        headers: { 'x-sveltekit-action': 'true' }
      });
      return response.status;
    }, `/communities/${communityId}/projects/${projectId}/tasks?/add`);

    expect([200, 403]).toContain(status);
    expect(await prisma.projectTask.count({ where: { projectId } })).toBe(0);
  });

  test('the community share counts in the 100% and can be 0', async ({ browser }) => {
    const author = await signInNewUser(browser);
    const other = await signInNewUser(browser);
    const { communityId, projectId } = await createDraft(author.id, other.id);
    const page = author.page;

    await page.goto(`/communities/${communityId}/projects/${projectId}/tasks`);

    const addForm = page.locator('form[action="?/add"]');
    await fillTask(page, addForm, { title: 'Backend', capacity: '3', percent: '85' });
    await addForm.getByRole('button', { name: 'Adicionar tarefa' }).click();
    await expect(page.getByTestId('task-total')).toContainText('85% de 100%');

    // The community takes the missing 15%.
    const shareForm = page.getByTestId('community-share');
    await shareForm.getByLabel('Percentual da comunidade (%)').fill('15');
    await shareForm.getByRole('button', { name: 'Salvar parte da comunidade' }).click();

    await expect(page.getByTestId('task-total')).toContainText('100% de 100%');
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).communityShare
    ).toBe(15);

    // The project is now ready to be submitted.
    await page.goto(`/communities/${communityId}/projects/${projectId}/edit`);
    await expect(page.getByRole('button', { name: 'Submeter à votação' })).toBeEnabled();
    await page.getByRole('button', { name: 'Submeter à votação' }).click();

    const proposal = await prisma.proposal.findUniqueOrThrow({
      where: { projectId },
      include: { voters: true }
    });
    expect(proposal.status).toBe('OPEN');
    expect(proposal.voters).toHaveLength(2);
  });
});
