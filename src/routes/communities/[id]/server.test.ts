import { beforeEach, describe, expect, it, vi } from 'vitest';

const { deleteCommunity } = vi.hoisted(() => ({
  deleteCommunity: vi.fn()
}));

vi.mock('../../../lib/server/services/community-deletion', () => ({
  deleteCommunity
}));

import { DELETE } from './+server';

const user = { id: 'owner', email: 'owner@example.com', name: 'Owner' };

function event(locals: { user: typeof user | null } = { user }) {
  return {
    params: { id: 'c1' },
    locals
  } as unknown as Parameters<typeof DELETE>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /communities/:id', () => {
  it('returns 401 when the user is not logged in', async () => {
    const response = await DELETE(event({ user: null }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'UNAUTHENTICATED' });
    expect(deleteCommunity).not.toHaveBeenCalled();
  });

  it('returns 204 with no body when the community is removed', async () => {
    deleteCommunity.mockResolvedValueOnce({ success: true });

    const response = await DELETE(event());

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(deleteCommunity).toHaveBeenCalledWith({ communityId: 'c1', actorId: 'owner' });
  });

  it.each([
    ['COMMUNITY_NOT_FOUND', 404],
    ['FORBIDDEN', 403],
    ['COMMUNITY_ALREADY_DELETED', 410],
    ['CONFLICT', 409]
  ] as const)('maps %s to status %i', async (reason, status) => {
    deleteCommunity.mockResolvedValueOnce({ success: false, reason });

    const response = await DELETE(event());

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: reason });
  });
});
