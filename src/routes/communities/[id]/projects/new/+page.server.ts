import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getCommunityDetails } from '../../../../../lib/server/services/community-listing';
import { createProject } from '../../../../../lib/server/services/project';
import { projectSchema } from '../../../../../lib/schemas/project';

export const load: PageServerLoad = async ({ params, locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const result = await getCommunityDetails(params.id, locals.user.id);

  if (!result.success) {
    error(404, 'Comunidade não encontrada');
  }

  if (result.community.participation.status !== 'MEMBER') {
    error(403, 'Apenas membros ativos podem criar projetos.');
  }

  return {
    community: {
      id: result.community.id,
      name: result.community.name
    }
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

    const result = await createProject(parsed.data, params.id, locals.user.id);

    if (!result.success) {
      if (result.reason === 'COMMUNITY_NOT_FOUND') {
        error(404, 'Comunidade não encontrada');
      }

      if (result.reason === 'NOT_ACTIVE_MEMBER') {
        error(403, 'Apenas membros ativos podem criar projetos.');
      }

      return fail(400, {
        success: false,
        errors: {
          title: ['Não foi possível criar o projeto. Verifique os dados e tente novamente.']
        },
        values
      });
    }

    redirect(303, `/communities/${params.id}/projects/${result.project.id}/edit`);
  }
};
