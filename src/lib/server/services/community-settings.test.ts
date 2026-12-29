// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  transaction,
  queryRaw,
  communityFindUnique,
  communityUpdate,
  membershipFindMany,
  rootFindUnique,
  createNotifications
} = vi.hoisted(() => {
  const queryRaw = vi.fn();
  const communityFindUnique = vi.fn();
  const communityUpdate = vi.fn();
  const membershipFindMany = vi.fn();
  const rootFindUnique = vi.fn();
  const createNotifications = vi.fn();

  const tx = {
    $queryRaw: queryRaw,
    community: {
      findUnique: communityFindUnique,
      update: communityUpdate
    },
    communityMembership: {
      findMany: membershipFindMany
    }
  };

  return {
    transaction: vi.fn((callback) => callback(tx)),
    queryRaw,
    communityFindUnique,
    communityUpdate,
    membershipFindMany,
    rootFindUnique,
    createNotifications
  };
});

vi.mock('../db', () => ({
  getPrisma: () => ({
    $transaction: transaction,
    community: {
      findUnique: rootFindUnique,
      findFirst: rootFindUnique
    }
  })
}));

vi.mock('./notification', () => ({
  createNotifications
}));

import { Prisma } from '../generated/prisma/client';
import { getCommunitySettings, updateCommunitySettings } from './community-settings';

const valid = {
  name: '  New name  ',
  description: 'New description',
  visibility: 'PRIVATE',
  joinPolicy: 'APPROVAL'
};

const currentSettings = {
  id: 'c1',
  name: 'Old name',
  description: 'Old description',
  visibility: 'PUBLIC',
  joinPolicy: 'OPEN'
};

const updatedSettings = {
  id: 'c1',
  name: 'New name',
  description: 'New description',
  visibility: 'PRIVATE',
  joinPolicy: 'APPROVAL'
};

beforeEach(() => {
  vi.clearAllMocks();

  queryRaw.mockResolvedValue([{ id: 'c1' }]);
  communityFindUnique.mockResolvedValue({ ...currentSettings });
  communityUpdate.mockResolvedValue({
    ...updatedSettings,
    updatedAt: new Date('2026-12-12T12:00:00.000Z')
  });
  membershipFindMany.mockResolvedValue([{ userId: 'member-1' }, { userId: 'member-2' }]);
  rootFindUnique.mockResolvedValue({ ...currentSettings });
  createNotifications.mockResolvedValue(undefined);
});

describe('getCommunitySettings', () => {
  it('returns the editable fields of a community', async () => {
    const settings = {
      id: 'c1',
      name: 'A',
      description: null,
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    };

    rootFindUnique.mockResolvedValueOnce(settings);

    expect(await getCommunitySettings('c1')).toEqual(settings);

    expect(rootFindUnique).toHaveBeenCalledWith({
      where: { id: 'c1', deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        visibility: true,
        joinPolicy: true
      }
    });
  });

  it('returns null when the community does not exist', async () => {
    rootFindUnique.mockResolvedValueOnce(null);

    expect(await getCommunitySettings('missing')).toBeNull();
  });
});

describe('updateCommunitySettings', () => {
  it('rejects invalid input without touching the database', async () => {
    const result = await updateCommunitySettings('c1', 'user-1', { ...valid, name: '   ' });

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(transaction).not.toHaveBeenCalled();
    expect(communityUpdate).not.toHaveBeenCalled();
  });

  it('rejects unknown visibility or join policy values', async () => {
    expect(
      await updateCommunitySettings('c1', 'user-1', { ...valid, visibility: 'SECRET' })
    ).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(await updateCommunitySettings('c1', 'user-1', { ...valid, joinPolicy: 'ANY' })).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(transaction).not.toHaveBeenCalled();
  });

  it('updates the four editable fields and trims the name', async () => {
    const result = await updateCommunitySettings('c1', 'user-1', valid);

    expect(result).toEqual({
      success: true,
      community: expect.objectContaining(updatedSettings)
    });

    expect(communityUpdate).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: {
        name: 'New name',
        description: 'New description',
        visibility: 'PRIVATE',
        joinPolicy: 'APPROVAL'
      },
      select: {
        id: true,
        name: true,
        description: true,
        visibility: true,
        joinPolicy: true,
        updatedAt: true
      }
    });
  });

  it('stores an empty description as null', async () => {
    await updateCommunitySettings('c1', 'user-1', { ...valid, description: '' });

    expect(communityUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: null
        })
      })
    );
  });

  it('does not update or notify when settings have not changed', async () => {
    communityFindUnique.mockResolvedValue({
      id: 'c1',
      name: 'New name',
      description: 'New description',
      visibility: 'PRIVATE',
      joinPolicy: 'APPROVAL'
    });

    const result = await updateCommunitySettings('c1', 'user-1', {
      ...valid,
      name: 'New name'
    });

    expect(result).toEqual({
      success: true,
      community: {
        id: 'c1',
        name: 'New name',
        description: 'New description',
        visibility: 'PRIVATE',
        joinPolicy: 'APPROVAL'
      }
    });

    expect(communityUpdate).not.toHaveBeenCalled();
    expect(membershipFindMany).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('returns COMMUNITY_NOT_FOUND when the community was removed', async () => {
    queryRaw.mockResolvedValue([{ id: 'c1', name: 'Arena', deletedAt: new Date() }]);

    const result = await updateCommunitySettings('c1', 'user-1', valid);

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    expect(communityUpdate).not.toHaveBeenCalled();
    expect(createNotifications).not.toHaveBeenCalled();
  });

  it('returns COMMUNITY_NOT_FOUND when the community does not exist', async () => {
    queryRaw.mockResolvedValue([]);

    const result = await updateCommunitySettings('missing', 'user-1', valid);

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(communityFindUnique).not.toHaveBeenCalled();
    expect(communityUpdate).not.toHaveBeenCalled();
  });

  it('returns COMMUNITY_NOT_FOUND when the community lookup returns null', async () => {
    communityFindUnique.mockResolvedValue(null);

    const result = await updateCommunitySettings('c1', 'user-1', valid);

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(communityUpdate).not.toHaveBeenCalled();
  });

  it('notifies active members other than the user who changed the settings', async () => {
    await updateCommunitySettings('c1', 'user-1', valid);

    expect(membershipFindMany).toHaveBeenCalledWith({
      where: {
        communityId: 'c1',
        status: 'ACTIVE',
        userId: { not: 'user-1' }
      },
      select: {
        userId: true
      }
    });

    expect(createNotifications).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userIds: ['member-1', 'member-2'],
        type: 'COMMUNITY_SETTINGS_UPDATED',
        title: 'Configurações da comunidade alteradas',
        message: 'As configurações da comunidade "New name" foram atualizadas.',
        eventKey: expect.stringMatching(/^community-settings-updated:c1:/),
        resourceType: 'COMMUNITY',
        resourceId: 'c1'
      })
    );
  });

  it('does not notify the user who changed the settings', async () => {
    await updateCommunitySettings('c1', 'user-1', valid);

    const notificationInput = createNotifications.mock.calls[0][1];

    expect(notificationInput.userIds).not.toContain('user-1');
  });

  it('does not fail when there are no other active members', async () => {
    membershipFindMany.mockResolvedValue([]);

    const result = await updateCommunitySettings('c1', 'user-1', valid);

    expect(result.success).toBe(true);

    expect(createNotifications).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userIds: []
      })
    );
  });

  it('maps a missing community (P2025) to COMMUNITY_NOT_FOUND', async () => {
    communityUpdate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('not found', {
        code: 'P2025',
        clientVersion: 'test'
      })
    );

    const result = await updateCommunitySettings('c1', 'user-1', valid);

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
  });

  it('rethrows unexpected database errors', async () => {
    communityUpdate.mockRejectedValue(new Error('db down'));

    await expect(updateCommunitySettings('c1', 'user-1', valid)).rejects.toThrow('db down');
  });

  it('propagates notification errors so the transaction can roll back', async () => {
    createNotifications.mockRejectedValue(new Error('notification failed'));

    await expect(updateCommunitySettings('c1', 'user-1', valid)).rejects.toThrow(
      'notification failed'
    );
  });
});
