import { describe, expect, it } from 'vitest';
import { DEFAULT_RULESET, parseRuleset, rulesetSchema } from './ruleset';

describe('parseRuleset', () => {
  it('accepts the default ruleset', () => {
    expect(parseRuleset(JSON.stringify(DEFAULT_RULESET))).toEqual(DEFAULT_RULESET);
  });

  it.each([
    ['not JSON', 'oi'],
    ['quorum above 100', JSON.stringify({ ...DEFAULT_RULESET, quorumPercent: 101 })],
    ['quorum zero', JSON.stringify({ ...DEFAULT_RULESET, quorumPercent: 0 })],
    ['approval 100', JSON.stringify({ ...DEFAULT_RULESET, approvalPercent: 100 })],
    ['fractional days', JSON.stringify({ ...DEFAULT_RULESET, votingDays: 1.5 })],
    ['negative community share', JSON.stringify({ ...DEFAULT_RULESET, minCommunityShare: -1 })],
    ['unknown voter rule', JSON.stringify({ ...DEFAULT_RULESET, whoCanVote: 'ANYONE' })],
    ['negative member days', JSON.stringify({ ...DEFAULT_RULESET, minMemberDays: -1 })],
    ['missing field', JSON.stringify({ quorumPercent: 50 })]
  ])('refuses %s', (_name, content) => {
    expect(parseRuleset(content)).toBeNull();
  });
});

describe('rulesetSchema', () => {
  it('says in Portuguese what is accepted', () => {
    const result = rulesetSchema.safeParse({ ...DEFAULT_RULESET, quorumPercent: Number.NaN });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe('O quórum vai de 1% a 100%.');
  });

  it('trims the free text', () => {
    expect(rulesetSchema.parse({ ...DEFAULT_RULESET, text: '  Sem spam.  ' }).text).toBe(
      'Sem spam.'
    );
  });
});
