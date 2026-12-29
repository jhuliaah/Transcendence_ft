import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPendingCommunityJoinRequests } = vi.hoisted(() => ({
  getPendingCommunityJoinRequests: vi.fn()
}));

vi.mock('../../../../lib/server/services/community-join-request', () => ({
  getPendingCommunityJoinRequests
}));

import { GET } from './+server';

const authenticatedUser = {
  id: 'user-1',
  email: 'admin@example.com',
  name: 'Admin'
};

function createEvent(user: typeof authenticatedUser | null = authenticatedUser) {
  return {
    params: { id: 'community-1' },
    locals: { user }
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /communities/[id]/join-requests', () => {
  it('rejects unauthenticated users', async () => {
    const response = await GET(createEvent(null));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: 'UNAUTHENTICATED'
    });

    expect(getPendingCommunityJoinRequests).not.toHaveBeenCalled();
  });

  it('returns 404 when the community does not exist', async () => {
    getPendingCommunityJoinRequests.mockResolvedValue({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    const response = await GET(createEvent());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: 'COMMUNITY_NOT_FOUND'
    });
  });

  it('rejects users without administrative permission', async () => {
    getPendingCommunityJoinRequests.mockResolvedValue({
      success: false,
      reason: 'FORBIDDEN'
    });

    const response = await GET(createEvent());

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'FORBIDDEN'
    });
  });

  it('returns pending requests for an authorized administrator', async () => {
    const requests = [
      {
        id: 'request-1',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        user: {
          id: 'requester-1',
          name: 'Requester',
          avatarUrl: null
        }
      }
    ];

    getPendingCommunityJoinRequests.mockResolvedValue({
      success: true,
      requests
    });

    const response = await GET(createEvent());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      requests: [
        {
          ...requests[0],
          createdAt: requests[0].createdAt.toISOString()
        }
      ]
    });

    expect(getPendingCommunityJoinRequests).toHaveBeenCalledOnce();
    expect(getPendingCommunityJoinRequests).toHaveBeenCalledWith('community-1', 'user-1');
  });
});
