import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createCommunitySchema } from '../../../lib/schemas/community';
import { readRulesForm } from '../../../lib/governance/rules-form';
import { rulesetSchema } from '../../../lib/governance/ruleset';
import { createCommunity } from '../../../lib/server/services/community';
import { PUBLIC_NAME_TAKEN_MESSAGE } from '../../../lib/server/services/community-name';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  return {
    user: locals.user
  };
};

export const actions: Actions = {
  default: async ({ request, locals }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const formData = await request.formData();

    const name = formData.get('name');
    const description = formData.get('description');
    const visibility = formData.get('visibility');
    const joinPolicy = formData.get('joinPolicy');

    const values = {
      name: typeof name === 'string' ? name : '',
      description: typeof description === 'string' ? description : '',
      visibility: typeof visibility === 'string' ? visibility : 'PUBLIC',
      joinPolicy: typeof joinPolicy === 'string' ? joinPolicy : 'OPEN'
    };

    const rules = readRulesForm(formData);

    const parsed = createCommunitySchema.safeParse(values);
    const parsedRules = rulesetSchema.safeParse(rules.input);

    if (!parsed.success || !parsedRules.success) {
      // One object with the errors of both schemas, keyed by field name.
      const errors: Record<string, string[] | undefined> = {
        ...(parsed.success ? {} : parsed.error.flatten().fieldErrors),
        ...(parsedRules.success ? {} : parsedRules.error.flatten().fieldErrors)
      };

      return fail(400, {
        success: false,
        errors,
        values,
        rules: rules.values
      });
    }

    let result;

    try {
      result = await createCommunity(parsed.data, locals.user.id, parsedRules.data);
    } catch (error) {
      console.error('Community creation failed:', error);

      return fail(500, {
        success: false,
        message: 'Algo deu errado. Tente de novo.',
        values,
        rules: rules.values
      });
    }

    if (!result.success && result.reason === 'NAME_TAKEN') {
      return fail(400, {
        success: false,
        errors: { name: [PUBLIC_NAME_TAKEN_MESSAGE] } as Record<string, string[] | undefined>,
        values,
        rules: rules.values
      });
    }

    if (!result.success) {
      return fail(400, {
        success: false,
        message: 'Os dados enviados são inválidos.',
        values,
        rules: rules.values
      });
    }

    redirect(303, `/communities/${result.community.id}`);
  }
};
