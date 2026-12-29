import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getProjectPage,
  requestTaskParticipation,
  decideTaskParticipation,
  leaveTask,
  startProjectExecution
} = vi.hoisted(() => ({
  getProjectPage: vi.fn(),
  requestTaskParticipation: vi.fn(),
  decideTaskParticipation: vi.fn(),
  leaveTask: vi.fn(),
  startProjectExecution: vi.fn()
}));

vi.mock('../../../../../lib/server/services/task-participation', () => ({
  getProjectPage,
  requestTaskParticipation,
  decideTaskParticipation,
  leaveTask
}));
vi.mock('../../../../../lib/server/services/project', () => ({ startProjectExecution }));

import { actions, load } from './+page.server';

const TASK_ID = 'cmtask000000000000000001';
const USER_ID = 'cmuser000000000000000001';
const user = { id: 'author-1', email: 'author@example.com', name: 'Autora' };
const params = { id: 'community-1', projectId: 'project-1' };

function event(data: Record<string, string> = {}, viewer: typeof user | null = user) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(data)) formData.set(key, value);

  return {
    params,
    locals: { user: viewer },
    depends: vi.fn(),
    request: new Request('http://localhost/', { method: 'POST', body: formData })
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('project page load', () => {
  it('sends visitors to the login', async () => {
    await expect(load(event({}, null))).rejects.toMatchObject({ status: 303, location: '/login' });
  });

  it('answers 404 when the project is not shown to the person', async () => {
    getProjectPage.mockResolvedValue(null);

    await expect(load(event())).rejects.toMatchObject({ status: 404 });
    expect(getProjectPage).toHaveBeenCalledWith('project-1', 'community-1', 'author-1');
  });

  it('says whether the person is the author', async () => {
    getProjectPage.mockResolvedValue({ id: 'project-1', authorId: 'author-1', tasks: [] });

    expect(await load(event())).toMatchObject({ isAuthor: true });
  });
});

describe('project page actions', () => {
  it('asks to participate in the task of the form', async () => {
    requestTaskParticipation.mockResolvedValue({ success: true, status: 'PENDING' });

    expect(await actions.join(event({ taskId: TASK_ID }))).toEqual({
      taskId: TASK_ID,
      success: true
    });
    expect(requestTaskParticipation).toHaveBeenCalledWith(TASK_ID, 'author-1', 'community-1');
  });

  it('explains a full task next to it', async () => {
    requestTaskParticipation.mockResolvedValue({ success: false, reason: 'TASK_FULL' });

    expect(await actions.join(event({ taskId: TASK_ID }))).toMatchObject({
      status: 409,
      data: { taskId: TASK_ID, message: 'Esta tarefa não tem mais vagas.' }
    });
  });

  it('refuses a form without a valid task', async () => {
    expect(await actions.join(event({ taskId: 'x' }))).toMatchObject({ status: 400 });
    expect(requestTaskParticipation).not.toHaveBeenCalled();
  });

  it.each([
    ['accept', true],
    ['refuse', false]
  ] as const)('%s decides the request of the person in the form', async (name, accept) => {
    decideTaskParticipation.mockResolvedValue({ success: true, status: 'ACCEPTED' });

    await actions[name](event({ taskId: TASK_ID, userId: USER_ID }));

    expect(decideTaskParticipation).toHaveBeenCalledWith(
      TASK_ID,
      USER_ID,
      'author-1',
      accept,
      'community-1'
    );
  });

  it('leaves the task', async () => {
    leaveTask.mockResolvedValue({ success: true, status: 'LEFT' });

    await actions.leave(event({ taskId: TASK_ID }));

    expect(leaveTask).toHaveBeenCalledWith(TASK_ID, 'author-1', 'community-1');
  });

  it('starts the execution, or says why not', async () => {
    startProjectExecution.mockResolvedValue({ success: false, reason: 'INVALID_STATE' });

    expect(await actions.start(event())).toMatchObject({
      status: 409,
      data: { message: 'Só um projeto aprovado pode começar a execução.' }
    });
    expect(startProjectExecution).toHaveBeenCalledWith('project-1', 'author-1', 'community-1');
  });
});
