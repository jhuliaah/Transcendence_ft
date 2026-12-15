import { beforeEach, describe, expect, it, vi } from 'vitest';

const { communityCreate, communityFindUnique } = vi.hoisted(() => ({
  communityCreate: vi.fn(),
  communityFindUnique: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({
    community: {
      create: communityCreate,
      findUnique: communityFindUnique,
      findFirst: communityFindUnique
    }
  })
}));

import { createCommunity, getCommunityMembers } from './community';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createCommunity', () => {
  it('creates a community with the creator as an active owner', async () => {
    communityCreate.mockResolvedValue({
      id: 'community-1',
      name: 'My Community'
    });

    const result = await createCommunity(
      {
        name: 'My Community',
        description: 'A community description.',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN'
      },
      'user-1'
    );

    expect(result).toEqual({
      success: true,
      community: {
        id: 'community-1',
        name: 'My Community'
      }
    });

    expect(communityCreate).toHaveBeenCalledWith({
      data: {
        name: 'My Community',
        description: 'A community description.',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        memberships: {
          create: {
            userId: 'user-1',
            role: 'OWNER',
            status: 'ACTIVE',
            joinedAt: expect.any(Date)
          }
        }
      },
      select: {
        id: true,
        name: true
      }
    });
  });

  it('stores an empty description as null', async () => {
    communityCreate.mockResolvedValue({
      id: 'community-1',
      name: 'My Community'
    });

    await createCommunity(
      {
        name: 'My Community',
        description: '',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN'
      },
      'user-1'
    );

    expect(communityCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: null
        })
      })
    );
  });

  it('rejects invalid input without accessing the database', async () => {
    const result = await createCommunity(
      {
        name: '',
        visibility: 'INVALID',
        joinPolicy: 'OPEN'
      },
      'user-1'
    );

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(communityCreate).not.toHaveBeenCalled();
  });
});

describe('getCommunityMembers', () => {
  it('returns NOT_FOUND when the community does not exist', async () => {
    communityFindUnique.mockResolvedValue(null);

    const result = await getCommunityMembers('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'NOT_FOUND'
    });
  });

  it('returns NOT_FOUND when a non-member accesses a private community', async () => {
    communityFindUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      memberships: []
    });

    const result = await getCommunityMembers('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'NOT_FOUND'
    });
  });

  it('returns active members to a non-member of a public community', async () => {
    const joinedAt = new Date('2026-11-01T10:00:00.000Z');

    communityFindUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      memberships: [
        {
          role: 'OWNER',
          joinedAt,
          user: {
            id: 'owner-1',
            name: 'Community Owner',
            avatarUrl: 'https://example.com/avatar.png'
          }
        }
      ]
    });

    const result = await getCommunityMembers('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      members: [
        {
          id: 'owner-1',
          name: 'Community Owner',
          avatarUrl: 'https://example.com/avatar.png',
          role: 'OWNER',
          joinedAt
        }
      ]
    });
  });

  it('returns active members to an active member of a private community', async () => {
    const joinedAt = new Date('2026-11-01T10:00:00.000Z');

    communityFindUnique.mockResolvedValue({
      visibility: 'PRIVATE',
      memberships: [
        {
          role: 'MEMBER',
          joinedAt,
          user: {
            id: 'user-1',
            name: 'Community Member',
            avatarUrl: null
          }
        }
      ]
    });

    const result = await getCommunityMembers('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      members: [
        {
          id: 'user-1',
          name: 'Community Member',
          avatarUrl: null,
          role: 'MEMBER',
          joinedAt
        }
      ]
    });
  });

  it('queries only active memberships', async () => {
    communityFindUnique.mockResolvedValue({
      visibility: 'PUBLIC',
      memberships: []
    });

    await getCommunityMembers('community-1', 'user-1');

    expect(communityFindUnique).toHaveBeenCalledWith({
      where: {
        id: 'community-1',
        deletedAt: null
      },
      select: {
        visibility: true,
        memberships: {
          where: {
            status: 'ACTIVE'
          },
          select: {
            role: true,
            joinedAt: true,
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true
              }
            }
          }
        }
      }
    });
  });
});
