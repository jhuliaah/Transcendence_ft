import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { LIVE_DATA } from '../../../../../lib/live-data';
import { idSchema } from '../../../../../lib/schemas/id';
import { startProjectExecution } from '../../../../../lib/server/services/project';
import {
  decideTaskParticipation,
  getProjectPage,
  leaveTask,
  requestTaskParticipation,
  type ParticipationFailureReason,
  type ParticipationResult
} from '../../../../../lib/server/services/task-participation';

export const load: PageServerLoad = async ({ params, locals, depends }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  // Requests and answers from other people show up without reloading the page.
  depends(LIVE_DATA);

  const project = await getProjectPage(params.projectId, params.id, locals.user.id);

  // Not a member, a draft or another community: the same 404, on purpose.
  if (!project) {
    error(404, 'Projeto não encontrado');
  }

  return { project, isAuthor: project.authorId === locals.user.id };
};

const MESSAGES: Record<ParticipationFailureReason, { status: number; message: string }> = {
  TASK_NOT_FOUND: { status: 404, message: 'Tarefa não encontrada.' },
  PARTICIPATION_NOT_FOUND: { status: 404, message: 'Pedido não encontrado.' },
  NOT_ACTIVE_MEMBER: {
    status: 403,
    message: 'Só membros ativos da comunidade participam das tarefas.'
  },
  NOT_IN_EXECUTION: { status: 409, message: 'O projeto não está em execução.' },
  FORBIDDEN: { status: 403, message: 'Só quem criou o projeto aceita ou recusa pedidos.' },
  ALREADY_PARTICIPATING: {
    status: 409,
    message: 'Você já participa ou já pediu para participar desta tarefa.'
  },
  TASK_FULL: { status: 409, message: 'Esta tarefa não tem mais vagas.' },
  NOT_PENDING: { status: 409, message: 'Este pedido já foi respondido.' },
  NOT_PARTICIPATING: { status: 409, message: 'Você não participa desta tarefa.' }
};

function answer(taskId: string, result: ParticipationResult) {
  if (result.success) return { taskId, success: true };

  const { status, message } = MESSAGES[result.reason];
  return fail(status, { taskId, message });
}

// The task (and, to decide, the person) comes from the form: checked before anything else.
async function readIds(request: Request, needsUser: boolean) {
  const formData = await request.formData();
  const taskId = String(formData.get('taskId') ?? '');
  const userId = String(formData.get('userId') ?? '');

  if (!idSchema.safeParse(taskId).success) return null;
  if (needsUser && !idSchema.safeParse(userId).success) return null;

  return { taskId, userId };
}

function decide(accept: boolean) {
  return async ({ params, locals, request }: RequestEvent<{ id: string; projectId: string }>) => {
    if (!locals.user) redirect(303, '/login');

    const ids = await readIds(request, true);
    if (!ids) return fail(400, { taskId: '', message: 'Pedido inválido.' });

    return answer(
      ids.taskId,
      await decideTaskParticipation(ids.taskId, ids.userId, locals.user.id, accept, params.id)
    );
  };
}

export const actions: Actions = {
  start: async ({ params, locals }) => {
    if (!locals.user) redirect(303, '/login');

    const result = await startProjectExecution(params.projectId, locals.user.id, params.id);

    if (!result.success) {
      if (result.reason === 'PROJECT_NOT_FOUND') error(404, 'Projeto não encontrado');
      if (result.reason === 'FORBIDDEN') {
        return fail(403, { taskId: '', message: 'Só quem criou o projeto começa a execução.' });
      }

      return fail(409, {
        taskId: '',
        message: 'Só um projeto aprovado pode começar a execução.'
      });
    }

    return { taskId: '', success: true };
  },

  join: async ({ params, locals, request }) => {
    if (!locals.user) redirect(303, '/login');

    const ids = await readIds(request, false);
    if (!ids) return fail(400, { taskId: '', message: 'Tarefa inválida.' });

    return answer(
      ids.taskId,
      await requestTaskParticipation(ids.taskId, locals.user.id, params.id)
    );
  },

  leave: async ({ params, locals, request }) => {
    if (!locals.user) redirect(303, '/login');

    const ids = await readIds(request, false);
    if (!ids) return fail(400, { taskId: '', message: 'Tarefa inválida.' });

    return answer(ids.taskId, await leaveTask(ids.taskId, locals.user.id, params.id));
  },

  accept: decide(true),
  refuse: decide(false)
};
