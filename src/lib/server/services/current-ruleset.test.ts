import { describe, expect, it, vi } from 'vitest';
import type { Prisma } from '../generated/prisma/client';
import { DEFAULT_RULESET } from '../../governance/ruleset';
import { getCurrentRuleset } from './current-ruleset';

// A transaction that only knows how to find the last rules event.
function txWith(content: string | null) {
  const findFirst = vi.fn().mockResolvedValue(content === null ? null : { content });

  return {
    tx: { event: { findFirst } } as unknown as Prisma.TransactionClient,
    findFirst
  };
}

describe('getCurrentRuleset', () => {
  it('reads the last rules event of the community', async () => {
    const rules = { ...DEFAULT_RULESET, quorumPercent: 70 };
    const { tx, findFirst } = txWith(JSON.stringify(rules));

    await expect(getCurrentRuleset(tx, 'community-1')).resolves.toEqual(rules);
    expect(findFirst).toHaveBeenCalledWith({
      where: { communityId: 'community-1', kind: 4100 },
      orderBy: { seq: 'desc' },
      select: { content: true }
    });
  });

  it('uses the defaults for a community without rules', async () => {
    const { tx } = txWith(null);

    await expect(getCurrentRuleset(tx, 'community-1')).resolves.toEqual(DEFAULT_RULESET);
  });

  it('fails instead of voting with rules it cannot read', async () => {
    const { tx } = txWith('{"quorumPercent": 50}');

    await expect(getCurrentRuleset(tx, 'community-1')).rejects.toThrow('could not be read');
  });
});
