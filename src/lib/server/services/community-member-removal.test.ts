import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authorizeCommunityAction, updateMany } = vi.hoisted(() => ({
  authorizeCommunityAction: vi.fn(),
  updateMany: vi.fn()
}));

vi.mock('./community-access', () => ({ authorizeCommunityAction }));
vi.mock('../db', () => ({
  getPrisma: () => ({ communityMembership: { updateMany } })
}));

import { removeCommunityMember } from './community-member-removal';

const params = { communityId: 'c1', actorId: 'actor', targetUserId: 'target' };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('removeCommunityMember', () => {
  it('asks for the member:remove permission with the target', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'OWNER' });
    updateMany.mockResolvedValueOnce({ count: 1 });

    await removeCommunityMember(params);

    expect(authorizeCommunityAction).toHaveBeenCalledWith({
      userId: 'actor',
      communityId: 'c1',
      action: 'member:remove',
      targetUserId: 'target'
    });
  });

  it.each(['NOT_MEMBER', 'FORBIDDEN', 'TARGET_NOT_FOUND', 'TARGET_PROTECTED'] as const)(
    'returns %s and does not touch the database when authorization denies it',
    async (reason) => {
      authorizeCommunityAction.mockResolvedValueOnce({ allowed: false, reason });

      expect(await removeCommunityMember(params)).toEqual({ success: false, reason });
      expect(updateMany).not.toHaveBeenCalled();
    }
  );

  it('marks only an active, non-owner membership as REMOVED and clears the join date', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    updateMany.mockResolvedValueOnce({ count: 1 });

    expect(await removeCommunityMember(params)).toEqual({ success: true });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'target',
        communityId: 'c1',
        status: 'ACTIVE',
        role: { not: 'OWNER' }
      },
      data: { status: 'REMOVED', joinedAt: null }
    });
  });

  it('returns TARGET_NOT_FOUND when the membership changed after the permission check', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    updateMany.mockResolvedValueOnce({ count: 0 });

    expect(await removeCommunityMember(params)).toEqual({
      success: false,
      reason: 'TARGET_NOT_FOUND'
    });
  });
});
