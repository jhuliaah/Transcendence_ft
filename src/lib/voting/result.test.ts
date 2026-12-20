import { describe, expect, it } from 'vitest';
import { requiredVotes, tally, type VotingCount, type VotingRules } from './result';

const DEFAULT_RULES: VotingRules = { quorumPercent: 50, approvalPercent: 50 };

function count(eligible: number, yes: number, no: number): VotingCount {
  return { eligible, yes, no };
}

describe('requiredVotes', () => {
  it('rounds the quorum up', () => {
    expect(requiredVotes(5, 50)).toBe(3);
    expect(requiredVotes(10, 50)).toBe(5);
    expect(requiredVotes(10, 51)).toBe(6);
    expect(requiredVotes(3, 1)).toBe(1);
    expect(requiredVotes(7, 100)).toBe(7);
  });

  it('is exact where floating point would round badly', () => {
    // 0.29 * 100 is 28.999999999999996 in floating point.
    expect(requiredVotes(100, 29)).toBe(29);
    expect(requiredVotes(50, 58)).toBe(29);
  });

  it('rejects invalid input', () => {
    expect(() => requiredVotes(0, 50)).toThrow(RangeError);
    expect(() => requiredVotes(10, 0)).toThrow(RangeError);
    expect(() => requiredVotes(10, 101)).toThrow(RangeError);
  });
});

describe('tally with the default rules (10 eligible members)', () => {
  it('approves at once with 6 Yes', () => {
    expect(tally(count(10, 6, 0), DEFAULT_RULES, false)).toBe('APPROVED');
  });

  it('stays open with 5 Yes', () => {
    expect(tally(count(10, 5, 0), DEFAULT_RULES, false)).toBe('OPEN');
  });

  it('rejects at once with 5 No', () => {
    expect(tally(count(10, 0, 5), DEFAULT_RULES, false)).toBe('REJECTED');
  });

  it('approves at the deadline with 4 Yes and 2 No', () => {
    expect(tally(count(10, 4, 2), DEFAULT_RULES, true)).toBe('APPROVED');
  });

  it('expires at the deadline with 3 votes (no quorum)', () => {
    expect(tally(count(10, 3, 0), DEFAULT_RULES, true)).toBe('EXPIRED');
    expect(tally(count(10, 0, 0), DEFAULT_RULES, true)).toBe('EXPIRED');
  });

  it('does not close only because the quorum was reached', () => {
    // 5 votes reach the quorum, but 3 Yes and 2 No can still go either way.
    expect(tally(count(10, 3, 2), DEFAULT_RULES, false)).toBe('OPEN');
  });

  it('rejects a tie', () => {
    expect(tally(count(10, 5, 5), DEFAULT_RULES, false)).toBe('REJECTED');
    expect(tally(count(10, 3, 3), DEFAULT_RULES, true)).toBe('REJECTED');
  });

  it('closes when everybody has voted, even before the deadline', () => {
    expect(tally(count(4, 2, 2), DEFAULT_RULES, false)).toBe('REJECTED');
    expect(tally(count(4, 3, 1), DEFAULT_RULES, false)).toBe('APPROVED');
  });
});

describe('tally with other rules', () => {
  it('needs more than 70% of the votes to approve', () => {
    const rules: VotingRules = { quorumPercent: 50, approvalPercent: 70 };

    expect(tally(count(10, 7, 3), rules, true)).toBe('REJECTED'); // exactly 70%: not more
    expect(tally(count(10, 8, 2), rules, true)).toBe('APPROVED');
    expect(tally(count(10, 8, 0), rules, false)).toBe('APPROVED'); // 8 Yes of 10 beats 70% even if the 2 missing vote No
  });

  it('treats an approval of 0% as "any Yes vote passes"', () => {
    const rules: VotingRules = { quorumPercent: 1, approvalPercent: 0 };

    expect(tally(count(10, 1, 9), rules, true)).toBe('APPROVED');
    expect(tally(count(10, 0, 1), rules, true)).toBe('REJECTED');
  });

  it('needs everybody with a 100% quorum', () => {
    const rules: VotingRules = { quorumPercent: 100, approvalPercent: 50 };

    expect(tally(count(4, 3, 0), rules, true)).toBe('EXPIRED');
    expect(tally(count(4, 4, 0), rules, false)).toBe('APPROVED');
  });

  it('does not close early without the quorum', () => {
    const rules: VotingRules = { quorumPercent: 80, approvalPercent: 50 };

    // 2 votes of 10 are below the 80% quorum, so it stays open until the deadline...
    expect(tally(count(10, 0, 2), rules, false)).toBe('OPEN');
    // ...and then expires.
    expect(tally(count(10, 0, 2), rules, true)).toBe('EXPIRED');
  });

  it('works with a single eligible member', () => {
    expect(tally(count(1, 1, 0), DEFAULT_RULES, false)).toBe('APPROVED');
    expect(tally(count(1, 0, 1), DEFAULT_RULES, false)).toBe('REJECTED');
    expect(tally(count(1, 0, 0), DEFAULT_RULES, false)).toBe('OPEN');
    expect(tally(count(1, 0, 0), DEFAULT_RULES, true)).toBe('EXPIRED');
  });

  it('gives the same answer for the same input', () => {
    const input = count(9, 4, 2);

    expect(tally(input, DEFAULT_RULES, false)).toBe(tally(input, DEFAULT_RULES, false));
  });
});

describe('tally input validation', () => {
  it.each([
    ['no eligible members', count(0, 0, 0)],
    ['negative votes', count(5, -1, 0)],
    ['fractional votes', count(5, 1.5, 0)],
    ['more votes than eligible members', count(5, 3, 3)],
    ['NaN', count(5, Number.NaN, 0)]
  ])('throws for %s', (_name, input) => {
    expect(() => tally(input, DEFAULT_RULES, false)).toThrow(RangeError);
  });

  it.each([
    ['quorum 0', { quorumPercent: 0, approvalPercent: 50 }],
    ['quorum above 100', { quorumPercent: 101, approvalPercent: 50 }],
    ['fractional quorum', { quorumPercent: 50.5, approvalPercent: 50 }],
    ['negative approval', { quorumPercent: 50, approvalPercent: -1 }],
    ['approval 100 (nothing could be more than 100%)', { quorumPercent: 50, approvalPercent: 100 }]
  ])('throws for %s', (_name, rules) => {
    expect(() => tally(count(10, 1, 1), rules, false)).toThrow(RangeError);
  });
});

// Brute force: for every small voting, an early answer must be the answer no matter how the
// members that are still missing end up voting (or not voting at all).
describe('early closing is safe', () => {
  const quorums = [1, 25, 34, 50, 51, 67, 80, 100];
  const approvals = [0, 25, 50, 51, 66, 67, 75, 99];
  let early = 0;
  let checked = 0;

  it('never changes after the voting closed early, in any completion', () => {
    for (const quorumPercent of quorums) {
      for (const approvalPercent of approvals) {
        const rules = { quorumPercent, approvalPercent };

        for (let eligible = 1; eligible <= 12; eligible++) {
          for (let yes = 0; yes <= eligible; yes++) {
            for (let no = 0; yes + no <= eligible; no++) {
              const open = tally({ eligible, yes, no }, rules, false);
              const missing = eligible - yes - no;

              if (open === 'OPEN') continue;
              early++;

              for (let moreYes = 0; moreYes <= missing; moreYes++) {
                for (let moreNo = 0; moreYes + moreNo <= missing; moreNo++) {
                  const later = tally(
                    { eligible, yes: yes + moreYes, no: no + moreNo },
                    rules,
                    true
                  );

                  checked++;
                  expect(later, JSON.stringify({ eligible, yes, no, moreYes, moreNo, rules })).toBe(
                    open
                  );
                }
              }
            }
          }
        }
      }
    }

    expect(early).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(early);
  });

  it('never reports a voting as open when nothing can change it', () => {
    // Only when everyone voted the answer is fixed; otherwise some completion differs or
    // the quorum is still missing. Spot-check the boundary.
    expect(tally(count(10, 5, 0), DEFAULT_RULES, false)).toBe('OPEN');
    expect(tally(count(10, 5, 4), DEFAULT_RULES, false)).toBe('OPEN');
    expect(tally(count(10, 5, 5), DEFAULT_RULES, false)).toBe('REJECTED');
  });
});
