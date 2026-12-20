import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getProjectForEditing, updateProject } from '../../../../../../lib/server/services/project';

import { projectSchema } from '../../../../../../lib/schemas/project';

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
      error(403, 'Apenas o autor pode editar este projeto.');
    }

    error(409, 'Este projeto não está mais em rascunho.');
  }

  // Evita que a URL de uma comunidade seja usada com um projeto de outra.
  if (result.project.communityId !== params.id) {
    error(404, 'Projeto não encontrado');
  }

  return {
    project: result.project
  };
};

export const actions: Actions = {
  default: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const formData = await request.formData();
    const values = {
      title: String(formData.get('title') ?? ''),
      description: String(formData.get('description') ?? '')
    };

    const parsed = projectSchema.safeParse(values);

    if (!parsed.success) {
      return fail(400, {
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        values
      });
    }

    const result = await updateProject(params.projectId, locals.user.id, parsed.data);

    if (!result.success) {
      if (result.reason === 'PROJECT_NOT_FOUND') {
        error(404, 'Projeto não encontrado');
      }

      if (result.reason === 'FORBIDDEN' || result.reason === 'NOT_ACTIVE_MEMBER') {
        error(403, 'Apenas o autor, ainda membro da comunidade, pode editar este projeto.');
      }

      if (result.reason === 'NOT_DRAFT' || result.reason === 'CONFLICT') {
        error(409, 'Este projeto não pode mais ser editado.');
      }

      return fail(400, {
        success: false,
        errors: {
          title: ['Não foi possível atualizar o projeto. Verifique os dados.']
        },
        values
      });
    }

    return {
      success: true,
      values: {
        title: result.project.title,
        description: result.project.description
      }
    };
  }
};
