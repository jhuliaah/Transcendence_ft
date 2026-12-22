import type { Prisma } from '../generated/prisma/client';

// TEMPORARY: moves to src/lib/governance/ruleset.ts (#11).
export type Ruleset = {
  quorumPercent: number;
  approvalPercent: number;
  votingDays: number;
  minCommunityShare: number;
  whoCanVote: 'ALL_MEMBERS' | 'ADMINS';
  minMemberDays: number;
  text: string;
};

const DEFAULT_RULESET: Ruleset = {
  quorumPercent: 50,
  approvalPercent: 50,
  votingDays: 7,
  minCommunityShare: 0,
  whoCanVote: 'ALL_MEMBERS',
  minMemberDays: 0,
  text: ''
};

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
