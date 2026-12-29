import type { Prisma } from '../generated/prisma/client';
import { RULES_KIND } from '../../governance/events';
import { DEFAULT_RULESET, parseRuleset, type Ruleset } from '../../governance/ruleset';

// The only way to get the rules: the last rules event (4100) of the community. Nothing else in
// the voting knows where they come from, and it is called only when a proposal opens: after
// that, the copy stored in the proposal rules.
export async function getCurrentRuleset(
  tx: Prisma.TransactionClient,
  communityId: string
): Promise<Ruleset> {
  const latest = await tx.event.findFirst({
    where: { communityId, kind: RULES_KIND },
    orderBy: { seq: 'desc' },
    select: { content: true }
  });

  // Communities created before the rules existed have no event: they keep the defaults.
  if (!latest) return { ...DEFAULT_RULESET };

  const ruleset = parseRuleset(latest.content);

  // Only the server writes this event, after checking it. Voting with other rules than the
  // community's would be worse than failing, so a broken event stops here.
  if (!ruleset) {
    throw new Error(`The rules of community ${communityId} could not be read`);
  }

  return ruleset;
}
