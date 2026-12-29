import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  authorizeCommunityAction,
  createNotifications,
  updateMany,
  findUniqueOrThrowMembership,
  findManyMemberships,
  findUniqueOrThrowCommunity
} = vi.hoisted(() => ({
  authorizeCommunityAction: vi.fn(),
  createNotifications: vi.fn(),
  updateMany: vi.fn(),
  findUniqueOrThrowMembership: vi.fn(),
  findManyMemberships: vi.fn(),
  findUniqueOrThrowCommunity: vi.fn()
}));

const releaseCommunityTasks = vi.fn();
const lockCommunity = vi.fn();
const lockMembership = vi.fn();

const tx = {
  communityMembership: {
    updateMany,
    findUniqueOrThrow: findUniqueOrThrowMembership,
    findMany: findManyMemberships
  },
  community: { findUniqueOrThrow: findUniqueOrThrowCommunity }
};

vi.mock('./community-access', () => ({ authorizeCommunityAction }));
vi.mock('./notification', () => ({ createNotifications }));
vi.mock('./task-release', () => ({
  releaseCommunityTasks: (...args: unknown[]) => releaseCommunityTasks(...args)
}));
vi.mock('./community-lifecycle', () => ({
  lockCommunity: (...args: unknown[]) => lockCommunity(...args),
  lockMembership: (...args: unknown[]) => lockMembership(...args)
}));
vi.mock('../db', () => ({
  getPrisma: () => ({
    $transaction: (callback: (client: typeof tx) => unknown) => callback(tx)
  })
}));

import { removeCommunityMember } from './community-member-removal';

const params = { communityId: 'c1', actorId: 'actor', targetUserId: 'target' };
const removedAt = new Date('2026-12-13T12:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();

  lockCommunity.mockResolvedValue({ state: 'ACTIVE', id: 'c1', name: 'Arena' });
  findUniqueOrThrowMembership.mockResolvedValue({ id: 'm1', updatedAt: removedAt });
  findUniqueOrThrowCommunity.mockResolvedValue({ name: 'Arena' });
  findManyMemberships.mockResolvedValue([{ userId: 'owner' }, { userId: 'other-admin' }]);
  lockMembership.mockResolvedValue({ role: 'ADMIN' });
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
      expect(createNotifications).not.toHaveBeenCalled();
    }
  );

  it.each(['DELETED', 'NOT_FOUND'] as const)(
    'returns NOT_MEMBER and changes nothing when the community is %s',
    async (state) => {
      authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'OWNER' });
      lockCommunity.mockResolvedValueOnce({ state });

      expect(await removeCommunityMember(params)).toEqual({
        success: false,
        reason: 'NOT_MEMBER'
      });
      expect(updateMany).not.toHaveBeenCalled();
      expect(createNotifications).not.toHaveBeenCalled();
    }
  );

  it.each([
    [null, 'NOT_MEMBER'],
    [{ role: 'MEMBER' }, 'FORBIDDEN']
  ])('refuses an actor whose locked membership is %j', async (actor, reason) => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    lockMembership.mockResolvedValueOnce(actor);

    expect(await removeCommunityMember(params)).toEqual({ success: false, reason });
    expect(updateMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('marks only an active membership the actor may manage as REMOVED and clears the join date', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    updateMany.mockResolvedValueOnce({ count: 1 });

    expect(await removeCommunityMember(params)).toEqual({ success: true });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'target',
        communityId: 'c1',
        status: 'ACTIVE',
        role: { in: ['MEMBER'] }
      },
      data: { status: 'REMOVED', joinedAt: null, removedAt: expect.any(Date) }
    });
  });

  it('returns TARGET_NOT_FOUND and notifies nobody when the membership changed after the permission check', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    updateMany.mockResolvedValueOnce({ count: 0 });

    expect(await removeCommunityMember(params)).toEqual({
      success: false,
      reason: 'TARGET_NOT_FOUND'
    });
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('notifies the removed member in the same transaction', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    updateMany.mockResolvedValueOnce({ count: 1 });

    await removeCommunityMember(params);

    expect(createNotifications).toHaveBeenCalledWith(tx, {
      userIds: ['target'],
      type: 'COMMUNITY_MEMBER_REMOVED_SELF',
      title: 'Você foi removido de uma comunidade',
      message: 'Você foi removido da comunidade "Arena".',
      eventKey: `community-member-removed:m1:${removedAt.getTime()}`,
      resourceType: 'COMMUNITY',
      resourceId: 'c1'
    });
  });

  it('notifies the other owners and admins, leaving out the actor', async () => {
    authorizeCommunityAction.mockResolvedValueOnce({ allowed: true, role: 'ADMIN' });
    updateMany.mockResolvedValueOnce({ count: 1 });

    await removeCommunityMember(params);

    expect(findManyMemberships).toHaveBeenCalledWith({
      where: {
        communityId: 'c1',
        status: 'ACTIVE',
        role: { in: ['OWNER', 'ADMIN'] },
        userId: { not: 'actor' }
      },
      select: { userId: true }
    });
    expect(createNotifications).toHaveBeenCalledWith(tx, {
      userIds: ['owner', 'other-admin'],
      type: 'COMMUNITY_MEMBER_REMOVED',
      title: 'Membro removido da comunidade',
      message: 'Um membro foi removido da comunidade "Arena".',
      eventKey: `community-member-removed:m1:${removedAt.getTime()}`,
      resourceType: 'COMMUNITY',
      resourceId: 'c1'
    });
  });
});
