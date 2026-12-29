import { describe, expect, it, vi } from 'vitest';
import { lockCommunity } from './community-lifecycle';

function txReturning(rows: unknown[]) {
  const queryRaw = vi.fn().mockResolvedValue(rows);

  return { tx: { $queryRaw: queryRaw } as never, queryRaw };
}

function sqlOf(queryRaw: ReturnType<typeof vi.fn>): string {
  const [strings, ...values] = queryRaw.mock.calls[0] as [string[], ...unknown[]];

  // Prisma.sql fragments are objects carrying their own text.
  return strings
    .map((part, index) => {
      const value = values[index] as { strings?: string[] } | undefined;

      return part + (value && typeof value === 'object' ? (value.strings ?? []).join('') : '');
    })
    .join('');
}

describe('lockCommunity', () => {
  it('returns the community when it exists and was not removed', async () => {
    const { tx } = txReturning([{ id: 'c1', name: 'Arena', deletedAt: null }]);

    expect(await lockCommunity(tx, 'c1')).toEqual({ state: 'ACTIVE', id: 'c1', name: 'Arena' });
  });

  it('reports a removed community as DELETED', async () => {
    const { tx } = txReturning([{ id: 'c1', name: 'Arena', deletedAt: new Date() }]);

    expect(await lockCommunity(tx, 'c1')).toEqual({ state: 'DELETED' });
  });

  it('reports a missing community as NOT_FOUND', async () => {
    const { tx } = txReturning([]);

    expect(await lockCommunity(tx, 'missing')).toEqual({ state: 'NOT_FOUND' });
  });

  it('takes a shared lock by default and an exclusive one on request', async () => {
    const shared = txReturning([]);
    const exclusive = txReturning([]);

    await lockCommunity(shared.tx, 'c1');
    await lockCommunity(exclusive.tx, 'c1', 'UPDATE');

    expect(sqlOf(shared.queryRaw)).toContain('FOR SHARE');
    expect(sqlOf(exclusive.queryRaw)).toContain('FOR UPDATE');
  });
});
