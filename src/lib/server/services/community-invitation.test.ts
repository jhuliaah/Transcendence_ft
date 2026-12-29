import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  acceptCommunityInvitation,
  createCommunityInvitation,
  getCommunityInvitation,
  rejectCommunityInvitation,
  revokeCommunityInvitation
} from './community-invitation';

const {
  communityFindUnique,
  membershipFindUnique,
  userFindUnique,
  invitationFindFirst,
  invitationFindUnique,
  invitationCreate,
  invitationUpdateMany,
  membershipUpdateMany,
  membershipCreate,
  notificationCreateMany,
  transaction
} = vi.hoisted(() => ({
  communityFindUnique: vi.fn(),
  membershipFindUnique: vi.fn(),
  userFindUnique: vi.fn(),
  invitationFindFirst: vi.fn(),
  invitationFindUnique: vi.fn(),
  invitationCreate: vi.fn(),
  invitationUpdateMany: vi.fn(),
  membershipUpdateMany: vi.fn(),
  membershipCreate: vi.fn(),
  notificationCreateMany: vi.fn(),
  transaction: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({
    community: { findUnique: communityFindUnique },
    communityMembership: { findUnique: membershipFindUnique },
    user: { findUnique: userFindUnique },
    communityInvitation: {
      findFirst: invitationFindFirst,
      findUnique: invitationFindUnique,
      create: invitationCreate,
      updateMany: invitationUpdateMany
    },
    notification: { createMany: notificationCreateMany },
    $transaction: transaction
  })
}));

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
  community: { findUnique: communityFindUnique },
  communityMembership: {
    findUnique: membershipFindUnique,
    updateMany: membershipUpdateMany,
    create: membershipCreate
  },
  user: { findUnique: userFindUnique },
  communityInvitation: {
    findFirst: invitationFindFirst,
    findUnique: invitationFindUnique,
    create: invitationCreate,
    updateMany: invitationUpdateMany
  },
  notification: { createMany: notificationCreateMany }
};

beforeEach(() => {
  vi.clearAllMocks();

  transaction.mockImplementation(async (callback) => callback(transactionClient));

  invitationUpdateMany.mockResolvedValue({ count: 1 });
  membershipUpdateMany.mockResolvedValue({ count: 1 });
  membershipCreate.mockResolvedValue({});
  notificationCreateMany.mockResolvedValue({ count: 1 });

  communityFindUnique.mockResolvedValue({
    id: 'community-1',
    name: 'Community'
  });

  membershipFindUnique
    .mockResolvedValueOnce({ role: 'OWNER', status: 'ACTIVE' })
    .mockResolvedValueOnce(null);

  userFindUnique.mockResolvedValue({ id: 'user-2' });

  invitationFindFirst.mockResolvedValue(null);

  invitationFindUnique.mockResolvedValue({
    id: 'invitation-1',
    communityId: 'community-1',
    invitedUserId: 'user-2',
    status: 'PENDING',
    community: { name: 'Community' }
  });

  invitationCreate.mockResolvedValue({
    id: 'invitation-1',
    status: 'PENDING',
    createdAt: new Date('2026-11-21T12:00:00.000Z'),
    expiresAt: new Date('2026-11-28T12:00:00.000Z')
  });
});

function expectNotification(userId: string, type: string, eventKey: string, message: string) {
  expect(notificationCreateMany).toHaveBeenCalledWith({
    data: [
      {
        userId,
        type,
        title: expect.any(String),
        message,
        eventKey,
        resourceType: 'COMMUNITY_INVITATION',
        resourceId: 'invitation-1'
      }
    ],
    skipDuplicates: true
  });
}

describe('createCommunityInvitation', () => {
  it('creates an invitation when the actor is an active owner', async () => {
    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.invitation.id).toBe('invitation-1');
      expect(result.invitation.status).toBe('PENDING');
    }

    expect(invitationCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        communityId: 'community-1',
        invitedById: 'user-1',
        invitedUserId: 'user-2',
        expiresAt: expect.any(Date)
      }),
      select: {
        id: true,
        status: true,
        createdAt: true,
        expiresAt: true
      }
    });

    const createData = invitationCreate.mock.calls[0][0].data;
    const validity = createData.expiresAt.getTime() - Date.now();

    expect(validity).toBeGreaterThan(6.99 * 24 * 60 * 60 * 1000);
    expect(validity).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);

    expectNotification(
      'user-2',
      'COMMUNITY_INVITATION_RECEIVED',
      'community-invitation:invitation-1:community_invitation_received',
      'Você recebeu um convite para participar da comunidade Community.'
    );
  });

  it('allows active admins to create invitations', async () => {
    membershipFindUnique
      .mockReset()
      .mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' })
      .mockResolvedValueOnce(null);

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result.success).toBe(true);
    expect(invitationCreate).toHaveBeenCalledOnce();
  });

  it('rejects invitations from regular members', async () => {
    membershipFindUnique.mockReset().mockResolvedValue({
      role: 'MEMBER',
      status: 'ACTIVE'
    });

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(userFindUnique).not.toHaveBeenCalled();
    expect(invitationCreate).not.toHaveBeenCalled();
  });

  it('rejects invitations from inactive owners', async () => {
    membershipFindUnique.mockReset().mockResolvedValue({
      role: 'OWNER',
      status: 'REMOVED'
    });

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(invitationCreate).not.toHaveBeenCalled();
  });

  it('rejects invitations when the actor has no membership', async () => {
    membershipFindUnique.mockReset().mockResolvedValue(null);

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(invitationCreate).not.toHaveBeenCalled();
  });

  it('rejects invitations to nonexistent communities', async () => {
    communityFindUnique.mockResolvedValue(null);

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'COMMUNITY_NOT_FOUND' });
    expect(membershipFindUnique).not.toHaveBeenCalled();
    expect(invitationCreate).not.toHaveBeenCalled();
  });

  it('rejects invitations to nonexistent users', async () => {
    userFindUnique.mockResolvedValue(null);

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'USER_NOT_FOUND' });
    expect(invitationCreate).not.toHaveBeenCalled();
  });

  it('rejects invitations to active members', async () => {
    membershipFindUnique
      .mockReset()
      .mockResolvedValueOnce({ role: 'OWNER', status: 'ACTIVE' })
      .mockResolvedValueOnce({ status: 'ACTIVE' });

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'ALREADY_MEMBER' });
    expect(invitationCreate).not.toHaveBeenCalled();
  });

  it('rejects duplicate pending invitations that have not expired', async () => {
    invitationFindFirst.mockResolvedValue({
      id: 'invitation-existing',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'ALREADY_PENDING' });
    expect(invitationCreate).not.toHaveBeenCalled();
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('revokes expired invitations before creating a new one', async () => {
    invitationFindFirst.mockResolvedValue({
      id: 'invitation-expired',
      expiresAt: new Date(Date.now() - 1000)
    });

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result.success).toBe(true);

    expect(invitationUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'invitation-expired',
        status: 'PENDING',
        expiresAt: { lte: expect.any(Date) }
      },
      data: { status: 'REVOKED' }
    });

    expect(invitationCreate).toHaveBeenCalledOnce();
  });

  it('returns ALREADY_PENDING when a concurrent request violates the unique index', async () => {
    const { Prisma } = await import('../generated/prisma/client');

    invitationCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1'
      })
    );

    const result = await createCommunityInvitation('community-1', 'user-2', 'user-1');

    expect(result).toEqual({ success: false, reason: 'ALREADY_PENDING' });
  });

  it('does not notify the actor when inviting themselves', async () => {
    const result = await createCommunityInvitation('community-1', 'user-1', 'user-1');

    expect(result.success).toBe(true);
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('propagates notification failure so the transaction can roll back', async () => {
    notificationCreateMany.mockRejectedValue(new Error('notification failed'));

    await expect(createCommunityInvitation('community-1', 'user-2', 'user-1')).rejects.toThrow(
      'notification failed'
    );

    expect(invitationCreate).toHaveBeenCalledOnce();
    expect(transaction).toHaveBeenCalledOnce();
  });
});

describe('getCommunityInvitation', () => {
  it('returns an invitation belonging to the authenticated user', async () => {
    const invitation = {
      id: 'invitation-1',
      status: 'PENDING',
      createdAt: new Date('2026-11-21T12:00:00.000Z'),
      expiresAt: new Date('2026-11-28T12:00:00.000Z'),
      community: { id: 'community-1', name: 'Community' }
    };

    invitationFindFirst.mockResolvedValue(invitation);

    const result = await getCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: true, invitation });

    expect(invitationFindFirst).toHaveBeenCalledWith({
      where: {
        id: 'invitation-1',
        invitedUserId: 'user-2',
        community: { deletedAt: null }
      },
      select: {
        id: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        community: {
          select: { id: true, name: true }
        }
      }
    });
  });

  it('does not expose invitations belonging to another user', async () => {
    invitationFindFirst.mockResolvedValue(null);

    const result = await getCommunityInvitation('invitation-1', 'user-3');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(invitationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'invitation-1', invitedUserId: 'user-3', community: { deletedAt: null } }
      })
    );
  });

  it('returns not found when the invitation does not exist', async () => {
    invitationFindFirst.mockResolvedValue(null);

    const result = await getCommunityInvitation('nonexistent', 'user-2');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
  });
});

describe('acceptCommunityInvitation', () => {
  const invitation = {
    id: 'invitation-1',
    communityId: 'community-1',
    invitedById: 'inviter-1',
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 86_400_000),
    community: { name: 'Community' }
  };

  beforeEach(() => {
    invitationFindFirst.mockReset();
    invitationFindFirst.mockResolvedValue(invitation);

    membershipFindUnique.mockReset();
    membershipFindUnique.mockResolvedValue(null);
  });

  it('accepts an invitation, creates membership and notifies the inviter', async () => {
    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({
      success: true,
      membership: {
        communityId: 'community-1',
        userId: 'user-2',
        role: 'MEMBER',
        status: 'ACTIVE'
      }
    });

    expect(transaction).toHaveBeenCalledOnce();

    expect(invitationUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'invitation-1',
        invitedUserId: 'user-2',
        status: 'PENDING',
        expiresAt: expect.objectContaining({ gt: expect.any(Date) })
      },
      data: { status: 'ACCEPTED' }
    });

    expect(membershipCreate).toHaveBeenCalledWith({
      data: {
        userId: 'user-2',
        communityId: 'community-1',
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: expect.any(Date)
      }
    });

    expectNotification(
      'inviter-1',
      'COMMUNITY_INVITATION_ACCEPTED',
      'community-invitation:invitation-1:community_invitation_accepted',
      'Seu convite para participar da comunidade Community foi aceito.'
    );
  });

  it('returns not found when the invitation does not belong to the user', async () => {
    invitationFindFirst.mockResolvedValue(null);

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects invitations that are not pending', async () => {
    invitationFindFirst.mockResolvedValue({ ...invitation, status: 'REVOKED' });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_PENDING' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects expired invitations', async () => {
    invitationFindFirst.mockResolvedValue({
      ...invitation,
      expiresAt: new Date(Date.now() - 86_400_000)
    });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'INVITATION_EXPIRED' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('does not accept invitations for existing active members', async () => {
    membershipFindUnique.mockResolvedValue({ id: 'membership-1', status: 'ACTIVE' });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'ALREADY_MEMBER' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('reactivates an existing inactive membership', async () => {
    membershipFindUnique.mockResolvedValue({ id: 'membership-1', status: 'REMOVED' });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result.success).toBe(true);

    expect(membershipUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'membership-1',
        status: { in: ['PENDING', 'REJECTED', 'REMOVED', 'LEFT'] }
      },
      data: {
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: expect.any(Date),
        removedAt: null
      }
    });

    expect(membershipCreate).not.toHaveBeenCalled();
  });

  it('returns conflict when another request accepts the invitation first', async () => {
    invitationUpdateMany.mockResolvedValue({ count: 0 });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'CONFLICT' });
    expect(membershipCreate).not.toHaveBeenCalled();
  });

  it('returns conflict when the membership cannot be reactivated', async () => {
    membershipFindUnique.mockResolvedValue({ id: 'membership-1', status: 'REMOVED' });
    membershipUpdateMany.mockResolvedValue({ count: 0 });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'CONFLICT' });
  });

  it('does not notify the inviter when the inviter is the accepting user', async () => {
    invitationFindFirst.mockResolvedValue({
      ...invitation,
      invitedById: 'user-2'
    });

    const result = await acceptCommunityInvitation('invitation-1', 'user-2');

    expect(result.success).toBe(true);
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('propagates notification failure during acceptance', async () => {
    notificationCreateMany.mockRejectedValue(new Error('notification failed'));

    await expect(acceptCommunityInvitation('invitation-1', 'user-2')).rejects.toThrow(
      'notification failed'
    );

    expect(invitationUpdateMany).toHaveBeenCalledOnce();
    expect(membershipCreate).toHaveBeenCalledOnce();
  });
});

describe('rejectCommunityInvitation', () => {
  const invitation = {
    id: 'invitation-1',
    invitedById: 'inviter-1',
    status: 'PENDING',
    community: { name: 'Community' }
  };

  beforeEach(() => {
    invitationFindFirst.mockReset();
    invitationFindFirst.mockResolvedValue(invitation);

    invitationUpdateMany.mockReset();
    invitationUpdateMany.mockResolvedValue({ count: 1 });
  });

  it('rejects an invitation and notifies its inviter', async () => {
    const result = await rejectCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: true });

    expect(invitationFindFirst).toHaveBeenCalledWith({
      where: { id: 'invitation-1', invitedUserId: 'user-2' },
      select: {
        id: true,
        communityId: true,
        invitedById: true,
        status: true,
        community: { select: { name: true } }
      }
    });

    expect(invitationUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'invitation-1',
        invitedUserId: 'user-2',
        status: 'PENDING'
      },
      data: { status: 'REJECTED' }
    });

    expectNotification(
      'inviter-1',
      'COMMUNITY_INVITATION_REJECTED',
      'community-invitation:invitation-1:community_invitation_rejected',
      'Seu convite para participar da comunidade Community foi recusado.'
    );
  });

  it('does not expose invitations belonging to another user', async () => {
    invitationFindFirst.mockResolvedValue(null);

    const result = await rejectCommunityInvitation('invitation-1', 'user-3');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('does not reject invitations that are no longer pending', async () => {
    invitationFindFirst.mockResolvedValue({ ...invitation, status: 'ACCEPTED' });

    const result = await rejectCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_PENDING' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('allows rejecting expired pending invitations', async () => {
    const result = await rejectCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: true });
    expect(invitationUpdateMany).toHaveBeenCalledOnce();
  });

  it('returns conflict when another operation changes the invitation first', async () => {
    invitationUpdateMany.mockResolvedValue({ count: 0 });

    const result = await rejectCommunityInvitation('invitation-1', 'user-2');

    expect(result).toEqual({ success: false, reason: 'CONFLICT' });
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('does not notify the actor when the inviter and invitee are the same user', async () => {
    invitationFindFirst.mockResolvedValue({
      ...invitation,
      invitedById: 'user-2'
    });

    const result = await rejectCommunityInvitation('invitation-1', 'user-2');

    expect(result.success).toBe(true);
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('propagates notification failure during rejection', async () => {
    notificationCreateMany.mockRejectedValue(new Error('notification failed'));

    await expect(rejectCommunityInvitation('invitation-1', 'user-2')).rejects.toThrow(
      'notification failed'
    );

    expect(invitationUpdateMany).toHaveBeenCalledOnce();
  });
});

describe('revokeCommunityInvitation', () => {
  const invitation = {
    id: 'invitation-1',
    communityId: 'community-1',
    invitedUserId: 'user-2',
    status: 'PENDING',
    community: { name: 'Community' }
  };

  beforeEach(() => {
    invitationFindUnique.mockReset();
    invitationFindUnique.mockResolvedValue(invitation);

    membershipFindUnique.mockReset();
    membershipFindUnique.mockResolvedValue({ role: 'OWNER', status: 'ACTIVE' });

    invitationUpdateMany.mockReset();
    invitationUpdateMany.mockResolvedValue({ count: 1 });
  });

  it('allows an active owner to revoke an invitation and notifies the invitee', async () => {
    const result = await revokeCommunityInvitation('invitation-1', 'owner-1');

    expect(result).toEqual({ success: true });

    expect(membershipFindUnique).toHaveBeenCalledWith({
      where: {
        userId_communityId: {
          userId: 'owner-1',
          communityId: 'community-1'
        }
      },
      select: { role: true, status: true }
    });

    expect(invitationUpdateMany).toHaveBeenCalledWith({
      where: { id: 'invitation-1', status: 'PENDING' },
      data: { status: 'REVOKED' }
    });

    expectNotification(
      'user-2',
      'COMMUNITY_INVITATION_REVOKED',
      'community-invitation:invitation-1:community_invitation_revoked',
      'Seu convite para participar da comunidade Community foi revogado.'
    );
  });

  it('allows active admins to revoke invitations', async () => {
    membershipFindUnique.mockResolvedValue({ role: 'ADMIN', status: 'ACTIVE' });

    const result = await revokeCommunityInvitation('invitation-1', 'admin-1');

    expect(result).toEqual({ success: true });
  });

  it('rejects regular members', async () => {
    membershipFindUnique.mockResolvedValue({ role: 'MEMBER', status: 'ACTIVE' });

    const result = await revokeCommunityInvitation('invitation-1', 'member-1');

    expect(result).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects inactive admins', async () => {
    membershipFindUnique.mockResolvedValue({ role: 'ADMIN', status: 'REMOVED' });

    const result = await revokeCommunityInvitation('invitation-1', 'admin-1');

    expect(result).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects actors without community membership', async () => {
    membershipFindUnique.mockResolvedValue(null);

    const result = await revokeCommunityInvitation('invitation-1', 'outsider-1');

    expect(result).toEqual({ success: false, reason: 'FORBIDDEN' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('returns not found for nonexistent invitations', async () => {
    invitationFindUnique.mockResolvedValue(null);

    const result = await revokeCommunityInvitation('unknown-invitation', 'owner-1');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(membershipFindUnique).not.toHaveBeenCalled();
  });

  it('does not revoke invitations that are no longer pending', async () => {
    invitationFindUnique.mockResolvedValue({ ...invitation, status: 'ACCEPTED' });

    const result = await revokeCommunityInvitation('invitation-1', 'owner-1');

    expect(result).toEqual({ success: false, reason: 'INVITATION_NOT_PENDING' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
  });

  it('allows revoking expired pending invitations', async () => {
    const result = await revokeCommunityInvitation('invitation-1', 'owner-1');

    expect(result).toEqual({ success: true });
    expect(invitationUpdateMany).toHaveBeenCalledOnce();
  });

  it('returns conflict when another operation changes the invitation first', async () => {
    invitationUpdateMany.mockResolvedValue({ count: 0 });

    const result = await revokeCommunityInvitation('invitation-1', 'owner-1');

    expect(result).toEqual({ success: false, reason: 'CONFLICT' });
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('does not notify the actor when revoking their own invitation', async () => {
    invitationFindUnique.mockResolvedValue({
      ...invitation,
      invitedUserId: 'owner-1'
    });

    const result = await revokeCommunityInvitation('invitation-1', 'owner-1');

    expect(result.success).toBe(true);
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('propagates notification failure during revocation', async () => {
    notificationCreateMany.mockRejectedValue(new Error('notification failed'));

    await expect(revokeCommunityInvitation('invitation-1', 'owner-1')).rejects.toThrow(
      'notification failed'
    );

    expect(invitationUpdateMany).toHaveBeenCalledOnce();
  });
});

describe('invitations of a removed community', () => {
  const pendingInvitation = {
    id: 'invitation-1',
    communityId: 'community-1',
    invitedById: 'owner-1',
    invitedUserId: 'user-2',
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 60_000),
    community: { name: 'Community' }
  };

  beforeEach(() => {
    // Overrides the "community exists" answer given by the top-level beforeEach.
    queryRaw.mockResolvedValue([{ id: 'community-1', name: 'Community', deletedAt: new Date() }]);
    invitationFindFirst.mockResolvedValue(pendingInvitation);
    invitationFindUnique.mockResolvedValue(pendingInvitation);
  });

  it('are not created', async () => {
    expect(await createCommunityInvitation('community-1', 'user-2', 'owner-1')).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
    expect(invitationCreate).not.toHaveBeenCalled();
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['accepted', () => acceptCommunityInvitation('invitation-1', 'user-2')],
    ['rejected', () => rejectCommunityInvitation('invitation-1', 'user-2')],
    ['revoked', () => revokeCommunityInvitation('invitation-1', 'owner-1')]
  ] as const)('are not %s', async (_name, run) => {
    expect(await run()).toEqual({ success: false, reason: 'INVITATION_NOT_FOUND' });
    expect(invitationUpdateMany).not.toHaveBeenCalled();
    expect(membershipCreate).not.toHaveBeenCalled();
    expect(membershipUpdateMany).not.toHaveBeenCalled();
    expect(notificationCreateMany).not.toHaveBeenCalled();
  });
});
