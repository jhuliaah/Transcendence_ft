import { beforeEach, describe, expect, it, vi } from 'vitest';

const { communityFindMany, communityFindUnique } = vi.hoisted(() => ({
  communityFindMany: vi.fn(),
  communityFindUnique: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({
    community: {
      findMany: communityFindMany,
      findUnique: communityFindUnique,
      findFirst: communityFindUnique
    }
  })
}));

import { getCommunityDetails, listPublicCommunities } from './community-listing';

beforeEach(() => {
  vi.clearAllMocks();
});

function listRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'community-1',
    name: 'Public Community',
    description: 'A description.',
    _count: { memberships: 3 },
    memberships: [],
    invitations: [],
    ...overrides
  };
}

function detailsRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'community-1',
    name: 'Community',
    description: null,
    visibility: 'PUBLIC',
    joinPolicy: 'OPEN',
    createdAt: new Date('2026-11-01T12:00:00Z'),
    _count: { memberships: 2 },
    memberships: [
      { userId: 'owner-1', status: 'ACTIVE', role: 'OWNER', user: { name: 'Owner Name' } }
    ],
    invitations: [],
    ...overrides
  };
}

describe('listPublicCommunities', () => {
  it('only queries public communities', async () => {
    communityFindMany.mockResolvedValue([]);

    await listPublicCommunities(null);

    expect(communityFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { visibility: 'PUBLIC', deletedAt: null } })
    );
  });

  it('filters by part of the name, still only among public communities', async () => {
    communityFindMany.mockResolvedValue([]);

    await listPublicCommunities(null, 'horta');

    expect(communityFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          visibility: 'PUBLIC',
          deletedAt: null,
          name: { contains: 'horta', mode: 'insensitive' }
        }
      })
    );
  });

  it('maps member count and participation for each community', async () => {
    communityFindMany.mockResolvedValue([
      listRow({ id: 'c-none' }),
      listRow({ id: 'c-member', memberships: [{ status: 'ACTIVE', role: 'ADMIN' }] }),
      listRow({ id: 'c-pending', memberships: [{ status: 'PENDING', role: 'MEMBER' }] }),
      listRow({ id: 'c-invited', invitations: [{ id: 'invitation-1' }] }),
      listRow({ id: 'c-rejected', memberships: [{ status: 'REJECTED', role: 'MEMBER' }] }),
      listRow({ id: 'c-removed', memberships: [{ status: 'REMOVED', role: 'MEMBER' }] })
    ]);

    const result = await listPublicCommunities('user-1');

    expect(result.map((community) => [community.id, community.participation])).toEqual([
      ['c-none', { status: 'NONE' }],
      ['c-member', { status: 'MEMBER', role: 'ADMIN' }],
      ['c-pending', { status: 'PENDING_REQUEST' }],
      ['c-invited', { status: 'INVITED' }],
      ['c-rejected', { status: 'REJECTED' }],
      ['c-removed', { status: 'REMOVED' }]
    ]);
    expect(result[0].memberCount).toBe(3);
  });
});

describe('getCommunityDetails', () => {
  it('returns COMMUNITY_NOT_FOUND for a nonexistent community', async () => {
    communityFindUnique.mockResolvedValue(null);

    await expect(getCommunityDetails('missing', 'user-1')).resolves.toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
  });

  it('returns a public community to an anonymous visitor with the owner name', async () => {
    communityFindUnique.mockResolvedValue(detailsRow());

    const result = await getCommunityDetails('community-1', null);

    expect(result).toEqual({
      success: true,
      community: expect.objectContaining({
        ownerName: 'Owner Name',
        memberCount: 2,
        participation: { status: 'NONE' }
      })
    });
  });

  it('does not treat the owner membership as the viewer membership', async () => {
    communityFindUnique.mockResolvedValue(detailsRow());

    const result = await getCommunityDetails('community-1', 'someone-else');

    expect(result.success && result.community.participation).toEqual({ status: 'NONE' });
  });

  it('hides a private community from anonymous visitors and outsiders', async () => {
    communityFindUnique.mockResolvedValue(detailsRow({ visibility: 'PRIVATE' }));

    await expect(getCommunityDetails('community-1', null)).resolves.toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    await expect(getCommunityDetails('community-1', 'outsider')).resolves.toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
  });

  it('hides a private community from a user whose join request is pending', async () => {
    communityFindUnique.mockResolvedValue(
      detailsRow({
        visibility: 'PRIVATE',
        memberships: [
          { userId: 'owner-1', status: 'ACTIVE', role: 'OWNER', user: { name: 'Owner' } },
          { userId: 'user-1', status: 'PENDING', role: 'MEMBER', user: { name: 'User' } }
        ]
      })
    );

    const result = await getCommunityDetails('community-1', 'user-1');

    expect(result.success).toBe(false);
  });

  it('shows a private community to an active member', async () => {
    communityFindUnique.mockResolvedValue(
      detailsRow({
        visibility: 'PRIVATE',
        memberships: [
          { userId: 'owner-1', status: 'ACTIVE', role: 'OWNER', user: { name: 'Owner' } },
          { userId: 'user-1', status: 'ACTIVE', role: 'MEMBER', user: { name: 'User' } }
        ]
      })
    );

    const result = await getCommunityDetails('community-1', 'user-1');

    expect(result.success && result.community.participation).toEqual({
      status: 'MEMBER',
      role: 'MEMBER'
    });
  });

  it('shows a private community to a user with a pending invitation', async () => {
    communityFindUnique.mockResolvedValue(
      detailsRow({ visibility: 'PRIVATE', invitations: [{ id: 'invitation-1' }] })
    );

    const result = await getCommunityDetails('community-1', 'user-1');

    expect(result.success && result.community.participation).toEqual({ status: 'INVITED' });
  });
});
