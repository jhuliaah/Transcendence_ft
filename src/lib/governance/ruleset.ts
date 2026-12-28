import { z } from 'zod';

// A whole number between min and max. The same message for every way of being wrong, so the
// form always says what is accepted.
function wholeNumber(min: number, max: number, message: string) {
  return z.number({ error: message }).int(message).min(min, message).max(max, message);
}

// The rules of a community. The limits are the lesson's suggestion: decide yours.
// Loosening a limit later is safe; tightening it breaks votings already open (see above).
export const rulesetSchema = z.object({
  // Minimum share of the eligible members who must vote, in percent.
  quorumPercent: wholeNumber(1, 100, 'O quórum vai de 1% a 100%.'),
  // A proposal passes with MORE than this share of "yes" among the votes.
  approvalPercent: wholeNumber(1, 99, 'A aprovação vai de 1% a 99%.'),
  votingDays: wholeNumber(1, 30, 'A votação dura de 1 a 30 dias.'),
  // The least a project must leave for the community, in percent.
  minCommunityShare: wholeNumber(0, 99, 'O mínimo da comunidade vai de 0% a 99%.'),
  whoCanVote: z.enum(['ALL_MEMBERS', 'ADMINS'], { error: 'Escolha quem pode votar.' }),
  // How long a member must be in the community before voting. 0 means from the first day.
  minMemberDays: wholeNumber(0, 365, 'O tempo mínimo vai de 0 a 365 dias.'),
  text: z.string().trim().max(5000, 'O texto pode ter no máximo 5000 caracteres.')
});

export type Ruleset = z.infer<typeof rulesetSchema>;

export const DEFAULT_RULESET: Ruleset = {
  quorumPercent: 50,
  approvalPercent: 50,
  votingDays: 7,
  minCommunityShare: 0,
  whoCanVote: 'ALL_MEMBERS',
  minMemberDays: 0,
  text: ''
};

// The event content is text (JSON). Anything that is not a valid ruleset is refused.
export function parseRuleset(content: string): Ruleset | null {
  let data: unknown;

  try {
    data = JSON.parse(content);
  } catch {
    return null;
  }

  const result = rulesetSchema.safeParse(data);

  return result.success ? result.data : null;
}
