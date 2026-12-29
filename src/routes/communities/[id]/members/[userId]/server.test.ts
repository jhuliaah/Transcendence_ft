import { beforeEach, describe, expect, it, vi } from 'vitest';

const { removeCommunityMember } = vi.hoisted(() => ({
  removeCommunityMember: vi.fn()
}));

vi.mock('../../../../../lib/server/services/community-member-removal', () => ({
  removeCommunityMember
}));

import { DELETE } from './+server';

const user = { id: 'actor', email: 'actor@example.com', name: 'Actor' };

function event(locals: { user: typeof user | null } = { user }) {
  return {
    params: { id: 'c1', userId: 'target' },
    locals
  } as unknown as Parameters<typeof DELETE>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('DELETE /communities/:id/members/:userId', () => {
  it('returns 401 when the user is not logged in', async () => {
    const response = await DELETE(event({ user: null }));

    expect(response.status).toBe(401);
    expect(removeCommunityMember).not.toHaveBeenCalled();
  });

  it('returns 204 when the member is removed', async () => {
    removeCommunityMember.mockResolvedValueOnce({ success: true });

    const response = await DELETE(event());

    expect(response.status).toBe(204);
    expect(removeCommunityMember).toHaveBeenCalledWith({
      communityId: 'c1',
      actorId: 'actor',
      targetUserId: 'target'
    });
  });

  it.each([
    ['NOT_MEMBER', 404],
    ['TARGET_NOT_FOUND', 404],
    ['FORBIDDEN', 403],
    ['TARGET_PROTECTED', 403]
  ] as const)('maps %s to status %i', async (reason, status) => {
    removeCommunityMember.mockResolvedValueOnce({ success: false, reason });

    const response = await DELETE(event());

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: reason });
  });
});
