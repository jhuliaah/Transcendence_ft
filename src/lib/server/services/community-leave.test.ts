import { beforeEach, describe, expect, it, vi } from 'vitest';

const { transaction, queryRaw, membershipFindUnique, membershipCount, membershipUpdateMany } =
  vi.hoisted(() => {
    const queryRaw = vi.fn();
    const membershipFindUnique = vi.fn();
    const membershipCount = vi.fn();
    const membershipUpdateMany = vi.fn();

    const tx = {
      $queryRaw: queryRaw,
      communityMembership: {
        findUnique: membershipFindUnique,
        count: membershipCount,
        updateMany: membershipUpdateMany
      }
    };

    return {
      transaction: vi.fn((callback) => callback(tx)),
      queryRaw,
      membershipFindUnique,
      membershipCount,
      membershipUpdateMany
    };
  });

vi.mock('../db', () => ({
  getPrisma: () => ({
    $transaction: transaction
  })
}));

import { leaveCommunity } from './community-leave';

beforeEach(() => {
  vi.clearAllMocks();

  queryRaw.mockResolvedValue([{ id: 'community-1' }]);
  membershipCount.mockResolvedValue(1);
  membershipUpdateMany.mockResolvedValue({ count: 1 });
});

describe('leaveCommunity', () => {
  it('allows an active member to leave', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      role: 'MEMBER',
      status: 'ACTIVE'
    });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({ success: true });

    expect(membershipUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'membership-1',
        status: 'ACTIVE'
      },
      data: {
        status: 'LEFT',
        joinedAt: null
      }
    });

    expect(membershipCount).not.toHaveBeenCalled();
  });

  it('allows an admin to leave', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      role: 'ADMIN',
      status: 'ACTIVE'
    });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({ success: true });
    expect(membershipUpdateMany).toHaveBeenCalled();
    expect(membershipCount).not.toHaveBeenCalled();
  });

  it('allows an owner to leave when another active owner exists', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      role: 'OWNER',
      status: 'ACTIVE'
    });

    membershipCount.mockResolvedValue(1);

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({ success: true });

    expect(membershipCount).toHaveBeenCalledWith({
      where: {
        communityId: 'community-1',
        userId: { not: 'user-1' },
        role: 'OWNER',
        status: 'ACTIVE'
      }
    });

    expect(membershipUpdateMany).toHaveBeenCalled();
  });

  it('prevents the last active owner from leaving', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      role: 'OWNER',
      status: 'ACTIVE'
    });

    membershipCount.mockResolvedValue(0);

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'LAST_OWNER'
    });

    expect(membershipUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects nonexistent communities', async () => {
    queryRaw.mockResolvedValue([]);

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(membershipFindUnique).not.toHaveBeenCalled();
  });

  it('rejects users without a membership', async () => {
    membershipFindUnique.mockResolvedValue(null);

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'MEMBERSHIP_NOT_FOUND'
    });

    expect(membershipUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects memberships that are not active', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      role: 'MEMBER',
      status: 'LEFT',
      joinedAt: null
    });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'MEMBERSHIP_NOT_ACTIVE'
    });

    expect(membershipUpdateMany).not.toHaveBeenCalled();
  });

  it('returns conflict when the membership update affects no rows', async () => {
    membershipFindUnique.mockResolvedValue({
      id: 'membership-1',
      role: 'MEMBER',
      status: 'ACTIVE'
    });

    membershipUpdateMany.mockResolvedValue({ count: 0 });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'CONFLICT'
    });
  });
});
