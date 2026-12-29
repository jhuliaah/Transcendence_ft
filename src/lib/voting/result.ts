// Voting result rules that need no database: shared by the server and the pages.
//
// The functions are pure. They receive the counts and the rules that applied when the
// voting opened, and always return the same answer for the same input. Callers must pass
// the copy of the rules stored with the proposal, never the community's current rules.

// Both percentages are whole numbers, so every comparison below is exact integer math:
// there is no floating-point rounding in any decision.
export type VotingRules = {
  // Minimum share of the eligible members that must cast a vote (1 to 100).
  quorumPercent: number;
  // The Yes votes must be MORE than this share of the votes cast (0 to 99). It is a strict
  // comparison, so a tie never passes: with 50, a 5 to 5 vote is rejected.
  approvalPercent: number;
};

export type VotingCount = {
  // Members allowed to vote when the voting opened. The list is frozen.
  eligible: number;
  yes: number;
  no: number;
};

export type VotingOutcome = 'APPROVED' | 'REJECTED' | 'EXPIRED';

function assertCount(name: string, value: number, min: number) {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(`${name} must be an integer greater than or equal to ${min}`);
  }
}

function assertInRange(name: string, value: number, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer from ${min} to ${max}`);
  }
}

function validate({ eligible, yes, no }: VotingCount, rules: VotingRules) {
  assertCount('eligible', eligible, 1);
  assertCount('yes', yes, 0);
  assertCount('no', no, 0);
  assertInRange('quorumPercent', rules.quorumPercent, 1, 100);
  assertInRange('approvalPercent', rules.approvalPercent, 0, 99);

  if (yes + no > eligible) {
    throw new RangeError('votes cannot exceed the eligible members');
  }
}

/** Smallest number of votes that satisfies the quorum. Rounded up: 50% of 5 needs 3. */
export function requiredVotes(eligible: number, quorumPercent: number): number {
  assertCount('eligible', eligible, 1);
  assertInRange('quorumPercent', quorumPercent, 1, 100);

  return Math.ceil((eligible * quorumPercent) / 100);
}

// The result if nobody else votes. Without quorum nothing is ever approved, whatever the
// votes say. A tie rejects.
function finalOutcome({ eligible, yes, no }: VotingCount, rules: VotingRules): VotingOutcome {
  const votes = yes + no;

  if (votes * 100 < eligible * rules.quorumPercent) return 'EXPIRED';

  return yes * 100 > votes * rules.approvalPercent ? 'APPROVED' : 'REJECTED';
}

/**
 * Says whether a voting is still open and, when it is not, how it ended.
 *
 * It closes at the first of these:
 * - the votes still missing cannot change the result any more. With 10 eligible members
 *   and the default rules, 6 Yes approve at once and 5 No reject at once;
 * - the deadline passed (`deadlinePassed`), or everybody voted.
 *
 * Reaching the quorum alone neither closes the voting nor approves the proposal. If the
 * deadline passes without quorum, the proposal expires.
 *
 * Invalid input (negative or fractional counts, more votes than eligible members,
 * percentages out of range) throws a RangeError: it means the caller holds inconsistent
 * data and no result would be trustworthy.
 */
export function tally(
  count: VotingCount,
  rules: VotingRules,
  deadlinePassed: boolean
): VotingOutcome | 'OPEN' {
  validate(count, rules);

  const { eligible, yes, no } = count;
  const missing = eligible - yes - no;

  if (deadlinePassed || missing === 0) return finalOutcome(count, rules);

  const quorumMet = (yes + no) * 100 >= eligible * rules.quorumPercent;

  if (quorumMet) {
    // Even if every missing member votes No, it still passes. (Votes can never exceed the
    // eligible members, so the real share of Yes is at least this one.)
    if (yes * 100 > eligible * rules.approvalPercent) return 'APPROVED';

    // Even if every missing member votes Yes, it still does not pass.
    if ((yes + missing) * 100 <= eligible * rules.approvalPercent) return 'REJECTED';
  }

  return 'OPEN';
}
