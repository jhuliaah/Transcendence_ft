import { error, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getPrisma } from '../../../../../../lib/server/db';
import { announceEvents } from '../../../../../../lib/server/chat/announce';
import { submitProject } from '../../../../../../lib/server/services/project';

// There is nothing to show here: submitting is a POST from the edit page.
export const load: PageServerLoad = ({ params }) => {
  redirect(303, `/communities/${params.id}/projects/${params.projectId}/edit`);
};

export const actions: Actions = {
  default: async ({ params, locals }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const result = await submitProject(params.projectId, locals.user.id, params.id);

    if (!result.success) {
      if (result.reason === 'PROJECT_NOT_FOUND') {
        error(404, 'Projeto não encontrado');
      }

      if (result.reason === 'FORBIDDEN') {
        error(403, 'Apenas o autor pode submeter este projeto.');
      }

      if (result.reason === 'NOT_ACTIVE_MEMBER') {
        error(403, 'Apenas membros ativos podem submeter projetos.');
      }

      if (result.reason === 'INVALID_PROJECT') {
        error(422, 'O projeto ainda não está pronto para ser submetido.');
      }

      if (result.reason === 'NO_ELIGIBLE_VOTERS') {
        error(422, 'Nenhum membro pode votar neste projeto pelas regras da comunidade.');
      }

      error(409, 'Este projeto não está mais em rascunho.');
    }

    // The proposal is saved: tell whoever has the conversation open, so the card appears.
    const proposal = await getPrisma().proposal.findUnique({
      where: { projectId: params.projectId },
      select: { event: true }
    });

    if (proposal) announceEvents(params.id, [proposal.event]);

    redirect(303, `/communities/${params.id}`);
  }
};
