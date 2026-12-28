import type { Prisma } from '../generated/prisma/client';
import { DEFAULT_RULESET, type Ruleset } from '../../governance/ruleset';

// The only way to get the rules. Nothing else in the voting knows where they come from, and
// it is called only when a proposal opens: after that, the copy stored in the proposal rules.
// The parameters are unused for now, but already there so no caller changes later.
/* eslint-disable @typescript-eslint/no-unused-vars */
export async function getCurrentRuleset(
  _tx: Prisma.TransactionClient,
  _communityId: string
): Promise<Ruleset> {
  return { ...DEFAULT_RULESET };
}
/* eslint-enable @typescript-eslint/no-unused-vars */
