import { describe, expect, it } from 'vitest';
import { DEFAULT_RULESET } from '../governance/ruleset';
import { describeRulesChange } from './rules-change';

describe('describeRulesChange', () => {
  it('lists only what changes', () => {
    expect(
      describeRulesChange(DEFAULT_RULESET, {
        ...DEFAULT_RULESET,
        quorumPercent: 70,
        whoCanVote: 'ADMINS'
      })
    ).toEqual(['Quórum: 50% → 70%', 'Quem vota: todos os membros → só quem administra']);
  });

  it('is empty when nothing changes', () => {
    expect(describeRulesChange(DEFAULT_RULESET, { ...DEFAULT_RULESET })).toEqual([]);
  });
});
