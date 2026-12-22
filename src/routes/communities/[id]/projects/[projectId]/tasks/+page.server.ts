import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getProjectForEditing } from '../../../../../../lib/server/services/project';
import {
  addProjectTask,
  listProjectTasks,
  removeProjectTask,
  setProjectCommunityShare,
  updateProjectTask,
  type TaskFailureReason
} from '../../../../../../lib/server/services/project-task';
import {
  communityShareSchema,
  projectTaskSchema
} from '../../../../../../lib/schemas/project-task';
import { getPrisma } from '../../../../../../lib/server/db';
import { getCurrentRuleset } from '../../../../../../lib/server/services/current-ruleset';
import {
  getDistributionProblems,
  MAX_TASKS_PER_PROJECT,
  totalShare
} from '../../../../../../lib/projects/tasks';
import { idSchema } from '../../../../../../lib/schemas/id';

export const load: PageServerLoad = async ({ params, locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const result = await getProjectForEditing(params.projectId, locals.user.id);

  if (!result.success) {
    if (result.reason === 'NOT_FOUND') {
      error(404, 'Projeto não encontrado');
    }

    if (result.reason === 'FORBIDDEN') {
      error(403, 'Apenas o autor pode gerenciar as tarefas deste projeto.');
    }

    error(409, 'Este projeto não está mais em rascunho.');
  }

  if (result.project.communityId !== params.id) {
    error(404, 'Projeto não encontrado');
  }

  const tasks = await listProjectTasks(params.projectId);
  const ruleset = await getCurrentRuleset(getPrisma(), params.id);

  return {
    project: result.project,
    tasks,
    // Tasks plus the community: it must be exactly 100 to submit.
    total: totalShare(tasks, result.project.communityShare),
    communityShare: result.project.communityShare,
    minCommunityShare: ruleset.minCommunityShare,
    // Empty when the project can be submitted: the same rules the edit page uses.
    problems: getDistributionProblems(
      tasks,
      result.project.communityShare,
      ruleset.minCommunityShare
    ),
    maxTasks: MAX_TASKS_PER_PROJECT
  };
};

function readForm(formData: FormData) {
  return {
    title: String(formData.get('title') ?? ''),
    description: String(formData.get('description') ?? ''),
    stack: String(formData.get('stack') ?? ''),
    capacity: String(formData.get('capacity') ?? ''),
    percent: String(formData.get('percent') ?? '')
  };
}

// Reasons that mean the caller may not touch this project's tasks at all.
function throwForbiddenOrMissing(reason: TaskFailureReason): never | void {
  if (reason === 'PROJECT_NOT_FOUND' || reason === 'TASK_NOT_FOUND') {
    error(404, 'Projeto ou tarefa não encontrado');
  }

  if (reason === 'FORBIDDEN') {
    error(403, 'Apenas o autor pode gerenciar as tarefas deste projeto.');
  }

  if (reason === 'NOT_ACTIVE_MEMBER') {
    error(403, 'Apenas membros ativos podem gerenciar tarefas.');
  }

  if (reason === 'NOT_DRAFT') {
    error(409, 'Este projeto não está mais em rascunho.');
  }
}

export const actions: Actions = {
  add: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const values = readForm(await request.formData());
    const parsed = projectTaskSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, { action: 'add', errors: parsed.error.flatten().fieldErrors, values });
    }

    const result = await addProjectTask(params.projectId, locals.user.id, values, params.id);

    if (!result.success) {
      throwForbiddenOrMissing(result.reason);

      if (result.reason === 'TOO_MANY_TASKS') {
        return fail(400, {
          action: 'add',
          errors: { title: [`Um projeto pode ter no máximo ${MAX_TASKS_PER_PROJECT} tarefas.`] },
          values
        });
      }

      return fail(400, {
        action: 'add',
        errors: { title: ['Não foi possível adicionar a tarefa. Verifique os dados.'] },
        values
      });
    }

    return { action: 'add', success: true };
  },

  update: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const formData = await request.formData();
    const taskId = String(formData.get('taskId') ?? '');
    const values = readForm(formData);
    const parsed = projectTaskSchema.safeParse(values);

    if (!idSchema.safeParse(taskId).success) {
      return fail(400, {
        action: 'update',
        taskId,
        errors: { title: ['Não foi possível atualizar a tarefa. Verifique os dados.'] },
        values
      });
    }

    if (!parsed.success) {
      return fail(400, {
        action: 'update',
        taskId,
        errors: parsed.error.flatten().fieldErrors,
        values
      });
    }

    const result = await updateProjectTask(
      params.projectId,
      taskId,
      locals.user.id,
      values,
      params.id
    );

    if (!result.success) {
      throwForbiddenOrMissing(result.reason);

      return fail(400, {
        action: 'update',
        taskId,
        errors: { title: ['Não foi possível atualizar a tarefa. Verifique os dados.'] },
        values
      });
    }

    return { action: 'update', success: true };
  },

  share: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const values = {
      communityShare: String((await request.formData()).get('communityShare') ?? '')
    };
    const parsed = communityShareSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        action: 'share',
        errors: parsed.error.flatten().fieldErrors,
        shareValues: values
      });
    }

    const result = await setProjectCommunityShare(
      params.projectId,
      locals.user.id,
      values,
      params.id
    );

    if (!result.success) {
      throwForbiddenOrMissing(result.reason);

      return fail(400, {
        action: 'share',
        errors: { communityShare: ['Não foi possível salvar a parte da comunidade.'] },
        shareValues: values
      });
    }

    return { action: 'share', success: true };
  },

  remove: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const formData = await request.formData();
    const taskId = String(formData.get('taskId') ?? '');

    if (!idSchema.safeParse(taskId).success) {
      return fail(400, { action: 'remove' });
    }

    const result = await removeProjectTask(params.projectId, taskId, locals.user.id, params.id);

    if (!result.success) {
      throwForbiddenOrMissing(result.reason);
      return fail(400, { action: 'remove' });
    }

    return { action: 'remove', success: true };
  }
};
