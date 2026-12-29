import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  communityFindUnique,
  membershipFindUnique,
  membershipFindUniqueOrThrow,
  membershipFindFirst,
  membershipFindMany,
  membershipCreate,
  membershipUpdateMany,
  membershipDeleteMany,
  notificationCreateMany,
  transaction
} = vi.hoisted(() => ({
  communityFindUnique: vi.fn(),
  membershipFindUnique: vi.fn(),
  membershipFindUniqueOrThrow: vi.fn(),
  membershipFindFirst: vi.fn(),
  membershipFindMany: vi.fn(),
  membershipCreate: vi.fn(),
  membershipUpdateMany: vi.fn(),
  membershipDeleteMany: vi.fn(),
  notificationCreateMany: vi.fn(),
  transaction: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({
    community: {
      findUnique: communityFindUnique,
      findFirst: communityFindUnique,
      findUniqueOrThrow: communityFindUnique
    },
    communityMembership: {
      findUnique: membershipFindUnique,
      findUniqueOrThrow: membershipFindUniqueOrThrow,
      findFirst: membershipFindFirst,
      findMany: membershipFindMany,
      create: membershipCreate,
      updateMany: membershipUpdateMany,
      deleteMany: membershipDeleteMany
    },
    $transaction: transaction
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

// lockCommunity() runs a raw `SELECT ... FOR SHARE`. The fake answers it from the same
// `communityFindUnique` mock the tests already use, so "community does not exist" is still
// expressed as `communityFindUnique.mockResolvedValue(null)`.
const queryRaw = vi.fn(
  async (): Promise<Array<{ id: string; name: string; deletedAt: Date | null }>> => {
    const community = await communityFindUnique();

    return community ? [{ id: community.id, name: community.name, deletedAt: null }] : [];
  }
);

const transactionClient = {
  $queryRaw: queryRaw,
  community: {
    findUnique: communityFindUnique,
    findFirst: communityFindUnique,
    findUniqueOrThrow: communityFindUnique
  },
  communityMembership: {
    findUnique: membershipFindUnique,
    findUniqueOrThrow: membershipFindUniqueOrThrow,
    findFirst: membershipFindFirst,
    findMany: membershipFindMany,
    create: membershipCreate,
    updateMany: membershipUpdateMany,
    deleteMany: membershipDeleteMany
  },
  notification: {
    createMany: notificationCreateMany
  }
};

const requestUpdatedAt = new Date('2026-12-12T12:00:00.000Z');

beforeEach(() => {
  vi.clearAllMocks();

  transaction.mockImplementation(async (callback) => callback(transactionClient));

  communityFindUnique.mockResolvedValue({
    id: 'community-1',
    name: 'Test Community',
    joinPolicy: 'APPROVAL'
  });

  membershipFindUnique.mockResolvedValue(null);

  membershipFindUniqueOrThrow.mockResolvedValue({
    id: 'membership-1',
    status: 'PENDING',
    updatedAt: requestUpdatedAt
  });

  membershipFindFirst.mockResolvedValue({
    id: 'membership-1',
    userId: 'user-2',
    status: 'PENDING',
    updatedAt: requestUpdatedAt
  });

  membershipFindMany.mockResolvedValue([{ userId: 'owner-1' }, { userId: 'admin-1' }]);

  membershipCreate.mockResolvedValue({
    id: 'membership-1',
    status: 'PENDING'
  });

  membershipUpdateMany.mockResolvedValue({ count: 1 });
  membershipDeleteMany.mockResolvedValue({ count: 1 });
  notificationCreateMany.mockResolvedValue({ count: 1 });
});

describe('requestCommunityJoin', () => {
  it('creates a pending request for an approval community and notifies active managers', async () => {
    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: true,
      request: {
        id: 'membership-1',
        status: 'PENDING'
      }
    });

    expect(transaction).toHaveBeenCalledOnce();

    expect(membershipCreate).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        communityId: 'community-1',
        role: 'MEMBER',
        status: 'PENDING',
        joinedAt: null
      }
    });

    expect(membershipFindUniqueOrThrow).toHaveBeenCalledWith({
      where: {
        userId_communityId: {
          userId: 'user-1',
          communityId: 'community-1'
        }
      },
      select: {
        id: true,
        status: true,
        updatedAt: true
      }
    });

    expect(membershipFindMany).toHaveBeenCalledWith({
      where: {
        communityId: 'community-1',
        status: 'ACTIVE',
        role: { in: ['OWNER', 'ADMIN'] }
      },
      select: {
        userId: true
      }
    });

    expect(notificationCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: 'owner-1',
          type: 'COMMUNITY_JOIN_REQUEST_RECEIVED',
          title: 'Nova solicitação de entrada',
          message: expect.stringContaining('Test Community'),
          eventKey: `community-join-request:membership-1:${requestUpdatedAt.getTime()}:received`,
          resourceType: 'COMMUNITY',
          resourceId: 'community-1'
        }),
        expect.objectContaining({
          userId: 'admin-1',
          type: 'COMMUNITY_JOIN_REQUEST_RECEIVED'
        })
      ],
      skipDuplicates: true
    });
  });

  it('does not notify the requester when they are also a manager', async () => {
    membershipFindMany.mockResolvedValue([{ userId: 'user-1' }, { userId: 'owner-1' }]);

    await requestCommunityJoin('community-1', 'user-1');

    const notificationInput = notificationCreateMany.mock.calls[0][0];

    expect(notificationInput.data.map((item: { userId: string }) => item.userId)).toEqual([
      'owner-1'
    ]);
  });

  it('does not create notifications when there are no active managers', async () => {
    membershipFindMany.mockResolvedValue([]);

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result.success).toBe(true);
    expect(notificationCreateMany).not.toHaveBeenCalled();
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
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('creates an active membership for an open community without notifications', async () => {
    communityFindUnique.mockResolvedValue({
      id: 'community-1',
      name: 'Test Community',
      joinPolicy: 'OPEN'
    });

    membershipFindUniqueOrThrow.mockResolvedValue({
      id: 'membership-1',
      status: 'ACTIVE',
      updatedAt: requestUpdatedAt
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
      }
    });

    expect(membershipFindMany).not.toHaveBeenCalled();
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('rejects duplicate pending requests', async () => {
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
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('rejects requests from active members', async () => {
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
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('reactivates rejected requests and notifies managers again', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'REJECTED'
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

    expect(notificationCreateMany).toHaveBeenCalledOnce();
  });

  it('reactivates removed memberships', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'REMOVED'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result.success).toBe(true);
    expect(membershipUpdateMany).toHaveBeenCalledOnce();
    expect(notificationCreateMany).toHaveBeenCalledOnce();
  });

  it('reactivates left memberships', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'LEFT'
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result.success).toBe(true);
    expect(membershipUpdateMany).toHaveBeenCalledOnce();
    expect(notificationCreateMany).toHaveBeenCalledOnce();
  });

  it('does not notify when reactivation becomes active in an open community', async () => {
    communityFindUnique.mockResolvedValue({
      id: 'community-1',
      name: 'Test Community',
      joinPolicy: 'OPEN'
    });

    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      status: 'LEFT'
    });

    membershipFindUniqueOrThrow.mockResolvedValue({
      id: 'membership-1',
      status: 'ACTIVE',
      updatedAt: requestUpdatedAt
    });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result.success).toBe(true);
    expect(membershipUpdateMany).toHaveBeenCalledOnce();
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('returns the current status when a concurrent reactivation wins', async () => {
    membershipFindUnique
      .mockResolvedValueOnce({
        id: 'membership-1',
        status: 'LEFT'
      })
      .mockResolvedValueOnce({
        status: 'PENDING'
      });

    membershipUpdateMany.mockResolvedValue({ count: 0 });

    const result = await requestCommunityJoin('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'ALREADY_PENDING'
    });

    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('propagates notification failures so the transaction can roll back', async () => {
    notificationCreateMany.mockRejectedValue(new Error('notification failed'));

    await expect(requestCommunityJoin('community-1', 'user-1')).rejects.toThrow(
      'notification failed'
    );

    expect(membershipCreate).toHaveBeenCalledOnce();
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

  it('returns not found for nonexistent communities', async () => {
    communityFindUnique.mockResolvedValue(null);

    const result = await getCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(membershipFindUnique).not.toHaveBeenCalled();
  });
});

describe('cancelCommunityJoinRequest', () => {
  // Nobody here was removed before, so there is no removal to put back.
  beforeEach(() => {
    membershipUpdateMany.mockResolvedValue({ count: 0 });
  });

  it('puts the removal back instead of deleting the request of who was removed', async () => {
    membershipUpdateMany.mockResolvedValue({ count: 1 });

    expect(await cancelCommunityJoinRequest('community-1', 'user-1')).toEqual({ success: true });
    expect(membershipUpdateMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        communityId: 'community-1',
        status: 'PENDING',
        removedAt: { not: null }
      },
      data: { status: 'REMOVED' }
    });
    expect(membershipDeleteMany).not.toHaveBeenCalled();
  });

  it('cancels a pending request', async () => {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });
    membershipDeleteMany.mockResolvedValue({ count: 1 });

    const result = await cancelCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({ success: true });

    expect(membershipDeleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        communityId: 'community-1',
        status: 'PENDING',
        removedAt: null
      }
    });
  });

  it('does not cancel an active membership', async () => {
    communityFindUnique.mockResolvedValue({ id: 'community-1' });
    membershipDeleteMany.mockResolvedValue({ count: 0 });
    membershipFindUnique.mockResolvedValue({ status: 'ACTIVE' });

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

  it('returns community not found when the community does not exist', async () => {
    communityFindUnique.mockResolvedValue(null);

    const result = await cancelCommunityJoinRequest('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(membershipDeleteMany).not.toHaveBeenCalled();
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
    communityFindUnique.mockResolvedValue({
      id: 'community-1',
      name: 'Test Community'
    });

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
    it.each(['OWNER', 'ADMIN'] as const)(
      'allows %s to approve a pending request and notifies the applicant',
      async (role) => {
        authorizeAs(role);

        const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

        expect(result).toEqual({ success: true });

        expect(transaction).toHaveBeenCalledOnce();

        expect(membershipUpdateMany).toHaveBeenCalledWith({
          where: {
            id: 'request-1',
            communityId: 'community-1',
            status: 'PENDING'
          },
          data: {
            status: 'ACTIVE',
            joinedAt: expect.any(Date),
            removedAt: null
          }
        });

        expect(notificationCreateMany).toHaveBeenCalledWith({
          data: [
            expect.objectContaining({
              userId: 'user-2',
              type: 'COMMUNITY_JOIN_REQUEST_APPROVED',
              title: 'Solicitação aprovada',
              message: expect.stringContaining('Test Community'),
              eventKey: `community-join-request:membership-1:${requestUpdatedAt.getTime()}:approve`,
              resourceId: 'community-1'
            })
          ],
          skipDuplicates: true
        });
      }
    );

    it('denies approval by regular members', async () => {
      authorizeAs('MEMBER');

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('does not process an already processed request', async () => {
      authorizeAs('ADMIN');

      membershipFindFirst.mockResolvedValue({
        id: 'request-1',
        userId: 'user-2',
        status: 'REJECTED',
        updatedAt: requestUpdatedAt
      });

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_PENDING'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('returns not found for nonexistent requests', async () => {
      authorizeAs('ADMIN');
      membershipFindFirst.mockResolvedValue(null);

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_FOUND'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('returns not found for nonexistent communities', async () => {
      communityFindUnique.mockResolvedValue(null);

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
    });

    it('does not notify when the conditional update loses a race', async () => {
      authorizeAs('OWNER');
      membershipUpdateMany.mockResolvedValue({ count: 0 });

      const result = await approveCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_PENDING'
      });

      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('propagates notification failures so the transaction can roll back', async () => {
      authorizeAs('OWNER');
      notificationCreateMany.mockRejectedValue(new Error('notification failed'));

      await expect(
        approveCommunityJoinRequest('community-1', 'request-1', 'user-1')
      ).rejects.toThrow('notification failed');

      expect(membershipUpdateMany).toHaveBeenCalledOnce();
    });
  });

  describe('rejectCommunityJoinRequest', () => {
    it.each(['OWNER', 'ADMIN'] as const)(
      'allows %s to reject a pending request and notifies the applicant',
      async (role) => {
        authorizeAs(role);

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

        expect(notificationCreateMany).toHaveBeenCalledWith({
          data: [
            expect.objectContaining({
              userId: 'user-2',
              type: 'COMMUNITY_JOIN_REQUEST_REJECTED',
              title: 'Solicitação recusada',
              message: expect.stringContaining('Test Community'),
              eventKey: `community-join-request:membership-1:${requestUpdatedAt.getTime()}:reject`,
              resourceType: 'COMMUNITY',
              resourceId: 'community-1'
            })
          ],
          skipDuplicates: true
        });
      }
    );

    it('denies rejection by regular members', async () => {
      authorizeAs('MEMBER');

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('does not process an already processed request', async () => {
      authorizeAs('OWNER');

      membershipFindFirst.mockResolvedValue({
        id: 'request-1',
        userId: 'user-2',
        status: 'REJECTED',
        updatedAt: requestUpdatedAt
      });

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_PENDING'
      });

      expect(membershipUpdateMany).not.toHaveBeenCalled();
      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('returns not found for nonexistent requests', async () => {
      authorizeAs('ADMIN');
      membershipFindFirst.mockResolvedValue(null);

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_FOUND'
      });

      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('does not notify when the conditional update loses a race', async () => {
      authorizeAs('OWNER');
      membershipUpdateMany.mockResolvedValue({ count: 0 });

      const result = await rejectCommunityJoinRequest('community-1', 'request-1', 'user-1');

      expect(result).toEqual({
        success: false,
        reason: 'REQUEST_NOT_PENDING'
      });

      expect(notificationCreateMany).not.toHaveBeenCalled();
    });

    it('propagates notification failures so the transaction can roll back', async () => {
      authorizeAs('ADMIN');
      notificationCreateMany.mockRejectedValue(new Error('notification failed'));

      await expect(
        rejectCommunityJoinRequest('community-1', 'request-1', 'user-1')
      ).rejects.toThrow('notification failed');

      expect(membershipUpdateMany).toHaveBeenCalledOnce();
    });
  });
});

describe('a removed community', () => {
  const removed = [{ id: 'community-1', name: 'Test Community', deletedAt: new Date() }];

  it('rejects join requests and creates nothing', async () => {
    queryRaw.mockResolvedValueOnce(removed);

    expect(await requestCommunityJoin('community-1', 'user-2')).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(membershipCreate).not.toHaveBeenCalled();
    expect(membershipUpdateMany).not.toHaveBeenCalled();
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('does not cancel a pending request', async () => {
    queryRaw.mockResolvedValueOnce(removed);

    expect(await cancelCommunityJoinRequest('community-1', 'user-2')).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(membershipDeleteMany).not.toHaveBeenCalled();
  });

  it.each([
    ['approve', approveCommunityJoinRequest],
    ['reject', rejectCommunityJoinRequest]
  ] as const)('does not %s a pending request', async (_name, action) => {
    queryRaw.mockResolvedValueOnce(removed);

    expect(await action('community-1', 'membership-1', 'owner-1')).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(membershipUpdateMany).not.toHaveBeenCalled();
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });
});
