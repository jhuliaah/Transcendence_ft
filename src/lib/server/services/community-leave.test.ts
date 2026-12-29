import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  transaction,
  queryRaw,
  membershipFindUnique,
  membershipCount,
  membershipUpdateMany,
  membershipFindMany,
  createNotifications
} = vi.hoisted(() => {
  const queryRaw = vi.fn();
  const membershipFindUnique = vi.fn();
  const membershipCount = vi.fn();
  const membershipUpdateMany = vi.fn();
  const membershipFindMany = vi.fn();
  const createNotifications = vi.fn();

  const tx = {
    $queryRaw: queryRaw,
    communityMembership: {
      findUnique: membershipFindUnique,
      count: membershipCount,
      updateMany: membershipUpdateMany,
      findMany: membershipFindMany
    }
  };

  return {
    transaction: vi.fn((callback) => callback(tx)),
    queryRaw,
    membershipFindUnique,
    membershipCount,
    membershipUpdateMany,
    membershipFindMany,
    createNotifications
  };
});

vi.mock('../db', () => ({
  getPrisma: () => ({
    $transaction: transaction
  })
}));

vi.mock('./notification', () => ({
  createNotifications
}));

vi.mock('./task-release', () => ({ releaseCommunityTasks: vi.fn() }));

import { leaveCommunity } from './community-leave';

const membership = {
  id: 'membership-1',
  role: 'MEMBER',
  status: 'ACTIVE',
  updatedAt: new Date('2026-12-12T12:00:00.000Z')
};

beforeEach(() => {
  vi.clearAllMocks();

  queryRaw.mockResolvedValue([{ id: 'community-1' }]);
  membershipFindUnique.mockResolvedValue({ ...membership });
  membershipCount.mockResolvedValue(1);
  membershipUpdateMany.mockResolvedValue({ count: 1 });
  membershipFindMany.mockResolvedValue([{ userId: 'owner-1' }, { userId: 'admin-1' }]);
  createNotifications.mockResolvedValue(undefined);
});

describe('leaveCommunity', () => {
  it('allows an active member to leave', async () => {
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
      ...membership,
      role: 'ADMIN'
    });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({ success: true });
    expect(membershipUpdateMany).toHaveBeenCalled();
    expect(membershipCount).not.toHaveBeenCalled();
  });

  it('allows an owner to leave when another active owner exists', async () => {
    membershipFindUnique.mockResolvedValue({
      ...membership,
      role: 'OWNER'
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
      ...membership,
      role: 'OWNER'
    });

    membershipCount.mockResolvedValue(0);

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'LAST_OWNER'
    });

    expect(membershipUpdateMany).not.toHaveBeenCalled();
    expect(membershipFindMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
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
      ...membership,
      status: 'LEFT'
    });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'MEMBERSHIP_NOT_ACTIVE'
    });

    expect(membershipUpdateMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('returns conflict when the membership update affects no rows', async () => {
    membershipUpdateMany.mockResolvedValue({ count: 0 });

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'CONFLICT'
    });

    expect(membershipFindMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('notifies active owners and admins after a member leaves', async () => {
    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({ success: true });

    expect(membershipFindMany).toHaveBeenCalledWith({
      where: {
        communityId: 'community-1',
        userId: { not: 'user-1' },
        status: 'ACTIVE',
        role: { in: ['OWNER', 'ADMIN'] }
      },
      select: {
        userId: true
      }
    });

    expect(createNotifications).toHaveBeenCalledWith(expect.anything(), {
      userIds: ['owner-1', 'admin-1'],
      type: 'COMMUNITY_MEMBER_LEFT',
      title: 'Membro saiu da comunidade',
      message: 'Um membro saiu da comunidade.',
      eventKey: `community-member-left:membership-1:${membership.updatedAt.getTime()}`,
      resourceType: 'COMMUNITY',
      resourceId: 'community-1'
    });
  });

  it('does not notify the member who left', async () => {
    await leaveCommunity('community-1', 'user-1');

    const notificationInput = createNotifications.mock.calls[0][1];

    expect(notificationInput.userIds).not.toContain('user-1');
  });

  it('does not fail when there are no active administrators to notify', async () => {
    membershipFindMany.mockResolvedValue([]);

    const result = await leaveCommunity('community-1', 'user-1');

    expect(result).toEqual({ success: true });

    expect(createNotifications).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userIds: []
      })
    );
  });

  it('propagates notification errors so the transaction can roll back', async () => {
    createNotifications.mockRejectedValue(new Error('notification failed'));

    await expect(leaveCommunity('community-1', 'user-1')).rejects.toThrow('notification failed');
  });
});
