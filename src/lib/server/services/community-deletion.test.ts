import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  lockCommunity,
  membershipFindUnique,
  membershipFindMany,
  communityUpdateMany,
  createNotifications
} = vi.hoisted(() => ({
  lockCommunity: vi.fn(),
  membershipFindUnique: vi.fn(),
  membershipFindMany: vi.fn(),
  communityUpdateMany: vi.fn(),
  createNotifications: vi.fn()
}));

const tx = {
  communityMembership: { findUnique: membershipFindUnique, findMany: membershipFindMany },
  community: { updateMany: communityUpdateMany }
};

vi.mock('../db', () => ({
  getPrisma: () => ({
    $transaction: (callback: (client: typeof tx) => unknown) => callback(tx)
  })
}));
vi.mock('./community-lifecycle', () => ({
  lockCommunity: (...args: unknown[]) => lockCommunity(...args)
}));
vi.mock('./notification', () => ({ createNotifications }));

import { deleteCommunity } from './community-deletion';

const params = { communityId: 'c1', actorId: 'owner' };

beforeEach(() => {
  vi.clearAllMocks();

  lockCommunity.mockResolvedValue({ state: 'ACTIVE', id: 'c1', name: 'Arena' });
  membershipFindUnique.mockResolvedValue({ role: 'OWNER', status: 'ACTIVE' });
  membershipFindMany.mockResolvedValue([{ userId: 'admin' }, { userId: 'member' }]);
  communityUpdateMany.mockResolvedValue({ count: 1 });
});

describe('deleteCommunity', () => {
  it('locks the community exclusively before doing anything else', async () => {
    await deleteCommunity(params);

    expect(lockCommunity).toHaveBeenCalledWith(tx, 'c1', 'UPDATE');
  });

  it('marks an active community as removed with a conditional update', async () => {
    expect(await deleteCommunity(params)).toEqual({ success: true });

    expect(communityUpdateMany).toHaveBeenCalledWith({
      where: { id: 'c1', deletedAt: null },
      data: { deletedAt: expect.any(Date) }
    });
  });

  it('notifies the other active members once, keyed by the community', async () => {
    await deleteCommunity(params);

    expect(membershipFindMany).toHaveBeenCalledWith({
      where: { communityId: 'c1', status: 'ACTIVE', userId: { not: 'owner' } },
      select: { userId: true }
    });
    expect(createNotifications).toHaveBeenCalledWith(tx, {
      userIds: ['admin', 'member'],
      type: 'COMMUNITY_DELETED',
      title: 'Comunidade removida',
      message: 'A comunidade "Arena" foi removida pelo proprietário.',
      eventKey: 'community-deleted:c1',
      resourceType: 'COMMUNITY',
      resourceId: 'c1'
    });
  });

  it('returns COMMUNITY_NOT_FOUND for a nonexistent community', async () => {
    lockCommunity.mockResolvedValueOnce({ state: 'NOT_FOUND' });

    expect(await deleteCommunity(params)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(communityUpdateMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it.each([
    ['no membership', null],
    ['a pending request', { role: 'MEMBER', status: 'PENDING' }],
    ['a removed membership', { role: 'MEMBER', status: 'REMOVED' }],
    ['a membership that was left', { role: 'OWNER', status: 'LEFT' }]
  ])('hides the community from someone with %s', async (_label, membership) => {
    membershipFindUnique.mockResolvedValueOnce(membership);

    expect(await deleteCommunity(params)).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(communityUpdateMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'MEMBER'])('returns FORBIDDEN for an active %s', async (role) => {
    membershipFindUnique.mockResolvedValueOnce({ role, status: 'ACTIVE' });

    expect(await deleteCommunity(params)).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(communityUpdateMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('returns COMMUNITY_ALREADY_DELETED to the owner of a removed community', async () => {
    lockCommunity.mockResolvedValueOnce({ state: 'DELETED' });

    expect(await deleteCommunity(params)).toEqual({
      success: false,
      reason: 'COMMUNITY_ALREADY_DELETED'
    });
    expect(communityUpdateMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('still refuses a non-owner of a removed community with FORBIDDEN', async () => {
    lockCommunity.mockResolvedValueOnce({ state: 'DELETED' });
    membershipFindUnique.mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' });

    expect(await deleteCommunity(params)).toEqual({ success: false, reason: 'FORBIDDEN' });
  });

  it('returns CONFLICT and notifies nobody when the conditional update changes nothing', async () => {
    communityUpdateMany.mockResolvedValueOnce({ count: 0 });

    expect(await deleteCommunity(params)).toEqual({ success: false, reason: 'CONFLICT' });
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('propagates a notification failure so the transaction rolls back', async () => {
    createNotifications.mockRejectedValueOnce(new Error('boom'));

    await expect(deleteCommunity(params)).rejects.toThrow('boom');
  });
});
