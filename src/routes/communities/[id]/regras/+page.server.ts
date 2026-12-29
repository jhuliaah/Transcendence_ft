import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { readRulesForm } from '../../../../lib/governance/rules-form';
import { announceEvents } from '../../../../lib/server/chat/announce';
import { getPrisma } from '../../../../lib/server/db';
import { getCommunityDetails } from '../../../../lib/server/services/community-listing';
import { getCurrentRuleset } from '../../../../lib/server/services/current-ruleset';
import {
  proposeRulesChange,
  rulesChangeSchema
} from '../../../../lib/server/services/rules-proposal';

export const load: PageServerLoad = async ({ params, locals }) => {
  if (!locals.user) {
    redirect(303, '/login');
  }

  const result = await getCommunityDetails(params.id, locals.user.id);

  // Only active members propose; for everyone else the page does not exist.
  if (!result.success || result.community.participation.status !== 'MEMBER') {
    error(404, 'Comunidade não encontrada');
  }

  const [rules, openChange] = await Promise.all([
    getCurrentRuleset(getPrisma(), params.id),
    getPrisma().proposal.count({
      where: { communityId: params.id, type: 'RULES', status: 'OPEN' }
    })
  ]);

  return {
    community: { id: result.community.id, name: result.community.name },
    rules,
    hasOpenChange: openChange > 0
  };
};

const REFUSALS = {
  COMMUNITY_NOT_FOUND: [404, 'Comunidade não encontrada.'],
  NOT_ACTIVE_MEMBER: [403, 'Só membros da comunidade podem propor mudanças.'],
  ALREADY_OPEN: [409, 'Já existe uma votação de regras aberta. Espere ela terminar.'],
  UNCHANGED: [400, 'As regras propostas são iguais às de agora. Mude pelo menos uma.'],
  NO_ELIGIBLE_VOTERS: [422, 'Pelas regras de agora, ninguém pode votar nesta mudança.'],
  INVALID_INPUT: [400, 'Confira os campos marcados.']
} as const;

export const actions: Actions = {
  default: async ({ params, locals, request }) => {
    if (!locals.user) {
      redirect(303, '/login');
    }

    const formData = await request.formData();
    const rules = readRulesForm(formData);
    const reasonField = formData.get('reason');
    const reason = typeof reasonField === 'string' ? reasonField : '';

    const input = { reason, rules: rules.input };

    // Checked here only to point at the fields; the service checks it again.
    const parsed = rulesChangeSchema.safeParse(input);

    if (!parsed.success) {
      const errors: Record<string, string[] | undefined> = {};

      for (const issue of parsed.error.issues) {
        // `rules.quorumPercent` -> `quorumPercent`, the name the fields use.
        const field = String(issue.path.at(-1));
        errors[field] ??= [issue.message];
      }

      return fail(400, { errors, rules: rules.values, reason });
    }

    const result = await proposeRulesChange(params.id, locals.user.id, parsed.data);

    if (!result.success) {
      const [status, message] = REFUSALS[result.reason];

      return fail(status, { message, rules: rules.values, reason });
    }

    // The voting is saved: the card appears for whoever has the conversation open.
    announceEvents(params.id, [result.event]);

    redirect(303, `/communities/${params.id}`);
  }
};
