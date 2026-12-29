import { beforeEach, describe, expect, it, vi } from 'vitest';

const { queryRaw, getPrisma } = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  getPrisma: vi.fn()
}));

vi.mock('#lib/server/db.ts', () => ({
  getPrisma
}));

import { GET } from './+server';

beforeEach(() => {
  vi.clearAllMocks();

  getPrisma.mockReturnValue({
    $queryRaw: queryRaw
  });
});

describe('health endpoint', () => {
  it('returns 200 when the database is reachable', async () => {
    queryRaw.mockResolvedValue([{ '?column?': 1 }]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      status: 'ok',
      database: 'connected'
    });
    expect(getPrisma).toHaveBeenCalledOnce();
    expect(queryRaw).toHaveBeenCalledOnce();
  });

  it('returns 503 when the database is unreachable', async () => {
    queryRaw.mockRejectedValue(new Error('Database connection failed'));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      status: 'error',
      database: 'disconnected'
    });
    expect(getPrisma).toHaveBeenCalledOnce();
    expect(queryRaw).toHaveBeenCalledOnce();
  });

  it('returns 503 when Prisma initialization fails', async () => {
    getPrisma.mockImplementation(() => {
      throw new Error('Prisma initialization failed');
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      status: 'error',
      database: 'disconnected'
    });
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
