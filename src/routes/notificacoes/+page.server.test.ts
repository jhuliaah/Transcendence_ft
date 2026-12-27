import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_DATA } from '../../lib/live-data';

const { getNotifications, getCommunityDetails, getCommunityInvitation } = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  getCommunityDetails: vi.fn(),
  getCommunityInvitation: vi.fn()
}));

vi.mock('../../lib/server/services/notification', () => ({
  getNotifications
}));

vi.mock('../../lib/server/services/community-listing', () => ({
  getCommunityDetails
}));

vi.mock('../../lib/server/services/community-invitation', () => ({
  getCommunityInvitation
}));

import { load } from './+page.server';

type TestUser = {
  id: string;
  email: string;
  name: string | null;
};

const user: TestUser = {
  id: 'user-1',
  email: 'user@example.com',
  name: 'Test User'
};

function createEvent(currentUser: TestUser | null) {
  return { locals: { user: currentUser }, depends: vi.fn() } as unknown as Parameters<
    typeof load
  >[0];
}

type LoadResult = Exclude<Awaited<ReturnType<typeof load>>, void>;

async function loadPageData(currentUser: TestUser): Promise<LoadResult> {
  const result = await load(createEvent(currentUser));

  if (!result) {
    throw new Error('Expected the notifications page load to return data');
  }

  return result;
}

function notification(overrides: Record<string, unknown> = {}) {
  return {
    id: 'notification-1',
    userId: 'user-1',
    type: 'COMMUNITY_SETTINGS_UPDATED',
    title: 'Comunidade atualizada',
    message: 'As configurações foram atualizadas.',
    resourceType: 'COMMUNITY',
    resourceId: 'community-1',
    eventKey: 'community-1-updated',
    createdAt: new Date('2026-12-01T12:00:00Z'),
    readAt: null,
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getNotifications.mockResolvedValue([]);
});

describe('notifications page load', () => {
  it('is refreshed with the live page data', async () => {
    const event = createEvent(null);

    await expect(load(event)).rejects.toMatchObject({ status: 303 });

    expect(event.depends).toHaveBeenCalledWith(LIVE_DATA);
  });

  it('redirects unauthenticated users to login', async () => {
    await expect(load(createEvent(null))).rejects.toMatchObject({
      status: 303,
      location: '/login'
    });

    expect(getNotifications).not.toHaveBeenCalled();
  });

  it('redirects users without a name to complete their profile', async () => {
    await expect(load(createEvent({ ...user, name: null }))).rejects.toMatchObject({
      status: 303,
      location: '/completar-perfil'
    });

    expect(getNotifications).not.toHaveBeenCalled();
  });

  it('loads notifications belonging to the authenticated user', async () => {
    getNotifications.mockResolvedValue([notification()]);

    getCommunityDetails.mockResolvedValue({
      success: true,
      community: { id: 'community-1' }
    });

    const result = await loadPageData(user);

    expect(getNotifications).toHaveBeenCalledWith('user-1');

    expect(result.notifications).toEqual([
      expect.objectContaining({
        id: 'notification-1',
        communityId: 'community-1'
      })
    ]);
  });

  it('points a friendship notification to the profile, without looking up a community', async () => {
    getNotifications.mockResolvedValue([
      notification({ type: 'FRIEND_REQUEST', resourceType: 'USER', resourceId: 'user-2' })
    ]);

    const result = await loadPageData(user);

    expect(result.notifications).toEqual([
      expect.objectContaining({ communityId: null, profileId: 'user-2' })
    ]);
    expect(getCommunityDetails).not.toHaveBeenCalled();
  });

  it('resolves an invitation notification to its accessible community', async () => {
    getNotifications.mockResolvedValue([
      notification({
        resourceType: 'COMMUNITY_INVITATION',
        resourceId: 'invitation-1'
      })
    ]);

    getCommunityInvitation.mockResolvedValue({
      success: true,
      invitation: {
        id: 'invitation-1',
        community: {
          id: 'community-2',
          name: 'Community'
        }
      }
    });

    getCommunityDetails.mockResolvedValue({
      success: true,
      community: { id: 'community-2' }
    });

    const result = await loadPageData(user);

    expect(getCommunityInvitation).toHaveBeenCalledWith('invitation-1', 'user-1');
    expect(getCommunityDetails).toHaveBeenCalledWith('community-2', 'user-1');

    expect(result.notifications[0]).toEqual(
      expect.objectContaining({
        communityId: 'community-2'
      })
    );
  });

  it('does not resolve an invitation belonging to another user', async () => {
    getNotifications.mockResolvedValue([
      notification({
        resourceType: 'COMMUNITY_INVITATION',
        resourceId: 'foreign-invitation'
      })
    ]);

    getCommunityInvitation.mockResolvedValue({
      success: false,
      reason: 'INVITATION_NOT_FOUND'
    });

    const result = await loadPageData(user);

    expect(getCommunityInvitation).toHaveBeenCalledWith('foreign-invitation', 'user-1');
    expect(getCommunityDetails).not.toHaveBeenCalled();
    expect(result.notifications[0].communityId).toBeNull();
  });

  it('does not provide a destination for an inaccessible community', async () => {
    getNotifications.mockResolvedValue([notification()]);

    getCommunityDetails.mockResolvedValue({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    const result = await loadPageData(user);

    expect(result.notifications[0].communityId).toBeNull();
  });

  it('does not resolve notifications with missing resource identifiers', async () => {
    getNotifications.mockResolvedValue([
      notification({
        resourceType: 'COMMUNITY',
        resourceId: null
      })
    ]);

    const result = await loadPageData(user);

    expect(getCommunityDetails).not.toHaveBeenCalled();
    expect(result.notifications[0].communityId).toBeNull();
  });

  it('does not resolve unsupported resource types', async () => {
    getNotifications.mockResolvedValue([
      notification({
        resourceType: 'UNKNOWN_RESOURCE',
        resourceId: 'resource-1'
      })
    ]);

    const result = await loadPageData(user);

    expect(getCommunityDetails).not.toHaveBeenCalled();
    expect(getCommunityInvitation).not.toHaveBeenCalled();
    expect(result.notifications[0].communityId).toBeNull();
  });
});
