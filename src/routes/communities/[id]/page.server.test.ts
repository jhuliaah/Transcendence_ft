import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getCommunityDetails } = vi.hoisted(() => ({
  getCommunityDetails: vi.fn()
}));

vi.mock('../../../lib/server/services/community-listing', () => ({
  getCommunityDetails
}));

import { load } from './+page.server';

const user = { id: 'user-1', email: 'user@example.com', name: 'Test User' };

function createEvent(currentUser: typeof user | null) {
  return {
    params: { id: 'community-1' },
    locals: { user: currentUser }
  } as unknown as Parameters<typeof load>[0];
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('community details load', () => {
  it('passes the viewer id to the service and returns the community', async () => {
    const community = { id: 'community-1', name: 'Community' };
    getCommunityDetails.mockResolvedValue({ success: true, community });

    const result = await load(createEvent(user));

    expect(getCommunityDetails).toHaveBeenCalledWith('community-1', 'user-1');
    expect(result).toEqual({ community, isAuthenticated: true });
  });

  it('uses a null viewer for anonymous visitors', async () => {
    getCommunityDetails.mockResolvedValue({ success: true, community: {} });

    const result = await load(createEvent(null));

    expect(getCommunityDetails).toHaveBeenCalledWith('community-1', null);
    expect(result).toMatchObject({ isAuthenticated: false });
  });

  it('throws a 404 when the community is not found or not visible', async () => {
    getCommunityDetails.mockResolvedValue({ success: false, reason: 'COMMUNITY_NOT_FOUND' });

    await expect(load(createEvent(user))).rejects.toMatchObject({ status: 404 });
  });
});
