import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  communityFindUnique,
  membershipFindUnique,
  membershipFindUniqueOrThrow,
  membershipCreate,
  membershipUpdateMany,
  membershipDeleteMany,
  membershipFindMany
} = vi.hoisted(() => ({
  communityFindUnique: vi.fn(),
  membershipFindUnique: vi.fn(),
  membershipFindUniqueOrThrow: vi.fn(),
  membershipCreate: vi.fn(),
  membershipUpdateMany: vi.fn(),
  membershipDeleteMany: vi.fn(),
  membershipFindMany: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({
    community: {
      findUnique: communityFindUnique
    },
    communityMembership: {
      findUnique: membershipFindUnique,
      findUniqueOrThrow: membershipFindUniqueOrThrow,
      create: membershipCreate,
      updateMany: membershipUpdateMany,
      deleteMany: membershipDeleteMany,
      findMany: membershipFindMany
    }
  })
}));

import {
  requestCommunityJoin,
  getCommunityJoinRequest,
  cancelCommunityJoinRequest,
  getPendingCommunityJoinRequests,
  approveCommunityJoinRequest,
  rejectCommunityJoinRequest
} from './community-join-request';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('requestCommunityJoin', () => {
  it('creates a pending request for an approval community', async () => {
    communityFindUnique.mockResolvedValue({ joinPolicy: 'APPROVAL' });
    membershipFindUnique.mockResolvedValue(null);

    membershipCreate.mockResolvedValue({
      id: 'membership-1',
      status: 'PENDING'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      request: {
        id: 'membership-1',
        status: 'PENDING'
      }
    });

    expect(membershipCreate).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        communityId: 'community-1',
        role: 'MEMBER',
        status: 'PENDING',
        joinedAt: null
      },
      select: {
        id: true,
        status: true
      }
    });
  });

  it('rejects requests for nonexistent communities', async () => {
    communityFindUnique.mockResolvedValue(null);

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(membershipFindUnique).not.toHaveBeenCalled();
    expect(membershipCreate).not.toHaveBeenCalled();
  });

  it('creates an active membership for an open community', async () => {
    communityFindUnique.mockResolvedValue({ joinPolicy: 'OPEN' });
    membershipFindUnique.mockResolvedValue(null);

    membershipCreate.mockResolvedValue({
      id: 'membership-1',
      status: 'ACTIVE'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      request: {
        id: 'membership-1',
        status: 'ACTIVE'
      }
    });

    expect(membershipCreate).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        communityId: 'community-1',
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: expect.any(Date)
      },
      select: {
        id: true,
        status: true
      }
    });
  });

  it('rejects duplicate pending requests', async () => {
    communityFindUnique.mockResolvedValue({ joinPolicy: 'APPROVAL' });

    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'PENDING'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'ALREADY_PENDING'
    });

    expect(membershipCreate).not.toHaveBeenCalled();
  });

  it('rejects requests from active members', async () => {
    communityFindUnique.mockResolvedValue({ joinPolicy: 'APPROVAL' });

    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'ACTIVE'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'ALREADY_MEMBER'
    });

    expect(membershipCreate).not.toHaveBeenCalled();
  });

  it('reactivates rejected requests', async () => {
    communityFindUnique.mockResolvedValue({ joinPolicy: 'APPROVAL' });

    membershipFindUnique.mockResolvedValueOnce({
      id: 'membership-1',
      status: 'REJECTED'
    });

    membershipUpdateMany.mockResolvedValue({ count: 1 });

    membershipFindUniqueOrThrow.mockResolvedValue({
      id: 'membership-1',
      status: 'PENDING'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      request: {
        id: 'membership-1',
        status: 'PENDING'
      }
    });

    expect(membershipUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'membership-1',
        status: {
          in: ['REJECTED', 'REMOVED', 'LEFT']
        }
      },
      data: {
        status: 'PENDING',
        role: 'MEMBER',
        joinedAt: null
      }
    });
  });
});

describe('getCommunityJoinRequest', () => {
  it('returns the authenticated user request', async () => {
    const dates = {
      createdAt: new Date(),
      updatedAt: new Date()
    };

    communityFindUnique.mockResolvedValue({ id: 'community-1' });

    membershipFindUnique.mockResolvedValue({
      status: 'PENDING',
      ...dates
    });

    const result = await getCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      request: {
        status: 'PENDING',
        ...dates
      }
    });

    expect(membershipFindUnique).toHaveBeenCalledWith({
      where: {
        userId_communityId: {
          userId: 'user-1',
          communityId: 'community-1'
        }
      },
      select: {
        status: true,
        createdAt: true,
        updatedAt: true
      }
    });
  });

  it('returns null when the user has no request', async () => {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });
    membershipFindUnique.mockResolvedValue(null);

    const result = await getCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      request: null
    });
  });
});

describe('cancelCommunityJoinRequest', () => {
  it('cancels a pending request', async () => {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });
    membershipDeleteMany.mockResolvedValue({ count: 1 });

    const result = await cancelCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: true
    });

    expect(membershipDeleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        communityId: 'community-1',
        status: 'PENDING'
      }
    });
  });

  it('does not cancel an active membership', async () => {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });

    membershipDeleteMany.mockResolvedValue({ count: 0 });

    membershipFindUnique.mockResolvedValue({
      status: 'ACTIVE'
    });

    const result = await cancelCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'REQUEST_NOT_PENDING'
    });
  });

  it('returns not found when no membership exists', async () => {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });

    membershipDeleteMany.mockResolvedValue({ count: 0 });
    membershipFindUnique.mockResolvedValue(null);

    const result = await cancelCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'REQUEST_NOT_FOUND'
    });
  });
});

describe('administrative community join requests', () => {
  const pendingRequest = {
    id: 'request-1',
    createdAt: new Date(),
    user: {
      id: 'user-2',
      name: 'Test User',
      avatarUrl: null
    }
  };

  function authorizeAs(role: 'OWNER' | 'ADMIN' | 'MEMBER') {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });

    membershipFindUnique.mockResolvedValue({
      role,
      status: 'ACTIVE'
    });
  }

  describe('getPendingCommunityJoinRequests', () => {
    it.each(['OWNER', 'ADMIN'] as const)('allows %s to list pending requests', async (role) => {
      authorizeAs(role);
      membershipFindMany.mockResolvedValue([pendingRequest]);

      const result = await getPendingCommunityJoinRequests('community-1', 'user-1');

      expect(result).toEqual({
        success: true,
        requests: [pendingRequest]
      });

      expect(membershipFindMany).toHaveBeenCalledWith({
        where: {
          communityId: 'community-1',
          status: 'PENDING'
        },
        orderBy: {
          createdAt: 'asc'
        },
        select: {
          id: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              avatarUrl: true
            }
          }
        }
      });
    });

    it('denies access to regular members', async () => {
      authorizeAs('MEMBER');

      const result = await getPendingCommunityJoinRequests('community-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });

      expect(membershipFindMany).not.toHaveBeenCalled();
    });

    it('denies access to inactive administrators', async () => {
      communityFindUnique.mockResolvedValue({ id: 'community-1' });

      membershipFindUnique.mockResolvedValue({
        role: 'ADMIN',
        status: 'LEFT'
      });

      const result = await getPendingCommunityJoinRequests('community-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });

      expect(membershipFindMany).not.toHaveBeenCalled();
    });

    it('returns not found for nonexistent communities', async () => {
      communityFindUnique.mockResolvedValue(null);

      const result = await getPendingCommunityJoinRequests('community-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      });

      expect(membershipFindUnique).not.toHaveBeenCalled();
    });

    it('denies access to users without membership', async () => {
      communityFindUnique.mockResolvedValue({ id: 'community-1' });
      membershipFindUnique.mockResolvedValue(null);

      const result = await getPendingCommunityJoinRequests('community-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
    });
  });

  describe('approveCommunityJoinRequest', () => {
    it.each(['OWNER', 'ADMIN'] as const)('allows %s to approve a pending request', async (role) => {
      authorizeAs(role);
      membershipUpdateMany.mockResolvedValue({ count: 1 });

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({ success: true });

      expect(membershipUpdateMany).toHaveBeenCalledWith({
        where: {
          id: 'request-1',
          communityId: 'community-1',
          status: 'PENDING'
        },
        data: {
          status: 'ACTIVE',
          joinedAt: expect.any(Date)
        }
      });
    });

    it('denies approval by regular members', async () => {
      authorizeAs('MEMBER');

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
    });

    it('does not process an already processed request', async () => {
      authorizeAs('ADMIN');
      membershipUpdateMany.mockResolvedValue({ count: 0 });
      membershipFindUnique
        .mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' })
        .mockResolvedValueOnce({ status: 'REJECTED' });

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_PENDING'
      });
    });

    it('returns not found for nonexistent requests', async () => {
      authorizeAs('ADMIN');
      membershipUpdateMany.mockResolvedValue({ count: 0 });
      membershipFindUnique
        .mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' })
        .mockResolvedValueOnce(null);

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_FOUND'
      });
    });
  });

  describe('rejectCommunityJoinRequest', () => {
    it.each(['OWNER', 'ADMIN'] as const)('allows %s to reject a pending request', async (role) => {
      authorizeAs(role);
      membershipUpdateMany.mockResolvedValue({ count: 1 });

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({ success: true });

      expect(membershipUpdateMany).toHaveBeenCalledWith({
        where: {
          id: 'request-1',
          communityId: 'community-1',
          status: 'PENDING'
        },
        data: {
          status: 'REJECTED'
        }
      });
    });

    it('denies rejection by regular members', async () => {
      authorizeAs('MEMBER');

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
    });

    it('does not process an already processed request', async () => {
      authorizeAs('OWNER');
      membershipUpdateMany.mockResolvedValue({ count: 0 });
      membershipFindUnique
        .mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' })
        .mockResolvedValueOnce({ status: 'REJECTED' });

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_PENDING'
      });
    });
  });
});
