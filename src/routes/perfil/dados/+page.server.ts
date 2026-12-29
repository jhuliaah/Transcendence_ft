import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { MAX_IMPORT_BYTES, parseImport } from '../../../lib/data/import';
import { ID_PATTERN } from '../../../lib/chat/validate';
import { listMyCommunities } from '../../../lib/server/services/community-listing';
import { importProjects } from '../../../lib/server/services/data-import';

const SIGN_IN = '/login?next=%2Fperfil%2Fdados';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    redirect(303, SIGN_IN);
  }

  return { communities: await listMyCommunities(locals.user.id) };
};

function refuse(status: number, ...errors: string[]) {
  return fail(status, { errors });
}

export const actions: Actions = {
  import: async ({ locals, request }) => {
    if (!locals.user) {
      redirect(303, SIGN_IN);
    }

    const form = await request.formData();
    const communityId = form.get('communityId');
    const file = form.get('file');

    if (typeof communityId !== 'string' || !ID_PATTERN.test(communityId)) {
      return refuse(400, 'Escolha a comunidade.');
    }
    if (!(file instanceof File) || file.size === 0) {
      return refuse(400, 'Escolha um arquivo.');
    }
    if (file.size > MAX_IMPORT_BYTES) {
      return refuse(400, 'O arquivo pode ter no máximo 256 KB.');
    }

    const extension = file.name.toLowerCase().split('.').pop();
    if (extension !== 'json' && extension !== 'csv' && extension !== 'xml') {
      return refuse(400, 'Envie um arquivo .json, .csv ou .xml.');
    }

    const parsed = parseImport(await file.text(), extension);
    if (!parsed.ok) {
      return refuse(400, ...parsed.errors);
    }

    const result = await importProjects(locals.user.id, communityId, parsed.projects);
    if (!result.ok) {
      return refuse(403, 'Você não participa desta comunidade.');
    }

    return { imported: { projects: result.projects, tasks: result.tasks, communityId } };
  }
};
