import { beforeEach, describe, expect, it, vi } from 'vitest';

const { approveCommunityJoinRequest } = vi.hoisted(() => ({
  approveCommunityJoinRequest: vi.fn()
}));

vi.mock('../../../../../../lib/server/services/community-join-request', () => ({
  approveCommunityJoinRequest
}));

import { POST } from './+server';

const authenticatedUser = {
  id: 'admin-1',
  email: 'admin@example.com',
  name: 'Admin'
};

function createEvent(user: typeof authenticatedUser | null = authenticatedUser) {
  return {
    params: {
      id: 'community-1',
      requestId: 'request-1'
    },
    locals: { user }
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /communities/[id]/join-requests/[requestId]/approve', () => {
  it('rejects unauthenticated users', async () => {
    const response = await POST(createEvent(null));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'UNAUTHENTICATED' });
    expect(approveCommunityJoinRequest).not.toHaveBeenCalled();
  });

  it('returns 404 when the community does not exist', async () => {
    approveCommunityJoinRequest.mockResolvedValue({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    const response = await POST(createEvent());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'COMMUNITY_NOT_FOUND' });
  });

  it('returns 404 when the request does not exist', async () => {
    approveCommunityJoinRequest.mockResolvedValue({
      success: false,
      reason: 'REQUEST_NOT_FOUND'
    });

    const response = await POST(createEvent());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'REQUEST_NOT_FOUND' });
  });

  it('rejects users without administrative permission', async () => {
    approveCommunityJoinRequest.mockResolvedValue({
      success: false,
      reason: 'FORBIDDEN'
    });

    const response = await POST(createEvent());

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'FORBIDDEN' });
  });

  it('returns 409 when the request is no longer pending', async () => {
    approveCommunityJoinRequest.mockResolvedValue({
      success: false,
      reason: 'REQUEST_NOT_PENDING'
    });

    const response = await POST(createEvent());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'REQUEST_NOT_PENDING' });
  });

  it('approves the request and returns 204', async () => {
    approveCommunityJoinRequest.mockResolvedValue({ success: true });

    const response = await POST(createEvent());

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');

    expect(approveCommunityJoinRequest).toHaveBeenCalledOnce();
    expect(approveCommunityJoinRequest).toHaveBeenCalledWith('community-1', 'request-1', 'admin-1');
  });
});
