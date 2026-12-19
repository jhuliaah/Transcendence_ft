import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getCommunityDetails,
  getPendingCommunityJoinRequests,
  getCommunityMembers,
  getMyCommunityDrafts,
  requestCommunityJoin,
  getPendingInvitationId,
  acceptCommunityInvitation
} = vi.hoisted(() => ({
  requestCommunityJoin: vi.fn(),
  getPendingInvitationId: vi.fn(),
  acceptCommunityInvitation: vi.fn(),
  getCommunityDetails: vi.fn(),
  getPendingCommunityJoinRequests: vi.fn(),
  getCommunityMembers: vi.fn(),
  getMyCommunityDrafts: vi.fn()
}));

vi.mock('../../../lib/server/services/community', () => ({
  getCommunityMembers
}));

const conversations = [{ id: 'community-1', name: 'Community', lastMessage: null }];

vi.mock('../../../lib/server/services/chat-overview', () => ({
  listChatConversations: vi.fn(async () => conversations)
}));

vi.mock('../../../lib/server/services/community-listing', () => ({
  getCommunityDetails
}));

vi.mock('../../../lib/server/services/community-join-request', () => ({
  getPendingCommunityJoinRequests,
  requestCommunityJoin,
  cancelCommunityJoinRequest: vi.fn()
}));

vi.mock('../../../lib/server/services/community-invitation', () => ({
  getPendingInvitationId,
  acceptCommunityInvitation,
  rejectCommunityInvitation: vi.fn()
}));

vi.mock('../../../lib/server/services/project', () => ({
  getMyCommunityDrafts
}));

import { actions, load } from './+page.server';

const owner = { id: 'owner-1', email: 'owner@example.com', name: 'Owner' };
const admin = { id: 'admin-1', email: 'admin@example.com', name: 'Admin' };
const member = { id: 'member-1', email: 'member@example.com', name: 'Member' };

const requests = [
  {
    id: 'request-1',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    user: {
      id: 'applicant-1',
      name: 'Applicant',
      avatarUrl: null
    }
  }
];

function createEvent(currentUser: typeof owner | null) {
  return {
    params: { id: 'community-1' },
    locals: { user: currentUser }
  } as unknown as Parameters<typeof load>[0];
}

function createCommunity(role: 'OWNER' | 'ADMIN' | 'MEMBER') {
  return {
    id: 'community-1',
    name: 'Community',
    participation: { status: 'MEMBER', role }
  };
}

beforeEach(() => {
  vi.clearAllMocks();

  getPendingCommunityJoinRequests.mockResolvedValue({
    success: true,
    requests
  });

  getCommunityMembers.mockResolvedValue({
    success: true,
    members: [
      { id: 'owner-1', name: 'Owner' },
      { id: 'member-1', name: null }
    ]
  });
  getMyCommunityDrafts.mockResolvedValue([]);
});

function chatFor(userId: string) {
  return {
    userId,
    memberNames: { 'owner-1': 'Owner', 'member-1': 'Membro' },
    conversations
  };
}

describe('community details load', () => {
  it.each([
    [owner, 'OWNER'],
    [admin, 'ADMIN']
  ] as const)('loads pending requests for an active %s', async (currentUser, role) => {
    const community = createCommunity(role);

    getCommunityDetails.mockResolvedValue({ success: true, community });

    const result = await load(createEvent(currentUser));

    expect(getPendingCommunityJoinRequests).toHaveBeenCalledWith('community-1', currentUser.id);

    expect(result).toEqual({
      community,
      chat: chatFor(currentUser.id),
      myDrafts: [],
      isAuthenticated: true,
      canManageJoinRequests: true,
      requests
    });
  });

  it('does not load pending requests for a regular member', async () => {
    const community = createCommunity('MEMBER');

    getCommunityDetails.mockResolvedValue({ success: true, community });

    const result = await load(createEvent(member));

    expect(getPendingCommunityJoinRequests).not.toHaveBeenCalled();

    expect(result).toEqual({
      community,
      chat: chatFor(member.id),
      myDrafts: [],
      isAuthenticated: true,
      canManageJoinRequests: false,
      requests: []
    });
  });

  it('uses a null viewer for anonymous visitors', async () => {
    const community = {
      id: 'community-1',
      name: 'Community',
      participation: { status: 'NONE' }
    };

    getCommunityDetails.mockResolvedValue({ success: true, community });

    const result = await load(createEvent(null));

    expect(getCommunityDetails).toHaveBeenCalledWith('community-1', null);
    expect(getPendingCommunityJoinRequests).not.toHaveBeenCalled();

    expect(result).toEqual({
      community,
      chat: null,
      myDrafts: [],
      isAuthenticated: false,
      canManageJoinRequests: false,
      requests: []
    });
  });

  it('opens the chat to active members only', async () => {
    const community = {
      id: 'community-1',
      name: 'Community',
      participation: { status: 'PENDING' }
    };

    getCommunityDetails.mockResolvedValue({ success: true, community });

    const result = await load(createEvent(member));

    expect(getCommunityMembers).not.toHaveBeenCalled();
    expect(result).toMatchObject({ chat: null });
  });

  it('throws a 404 when the community is not found or not visible', async () => {
    getCommunityDetails.mockResolvedValue({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    await expect(load(createEvent(owner))).rejects.toMatchObject({ status: 404 });

    expect(getPendingCommunityJoinRequests).not.toHaveBeenCalled();
  });

  it('propagates an authorization failure from the requests service', async () => {
    const community = createCommunity('OWNER');

    getCommunityDetails.mockResolvedValue({ success: true, community });
    getPendingCommunityJoinRequests.mockResolvedValue({
      success: false,
      reason: 'FORBIDDEN'
    });

    await expect(load(createEvent(owner))).rejects.toMatchObject({ status: 403 });
  });
  it('loads the current user community drafts', async () => {
    const community = createCommunity('MEMBER');

    const drafts = [
      {
        id: 'draft-1',
        title: 'Projeto de teste',
        updatedAt: new Date('2026-12-19T10:00:00Z')
      }
    ];

    getCommunityDetails.mockResolvedValue({ success: true, community });
    getMyCommunityDrafts.mockResolvedValue(drafts);

    const result = await load(createEvent(member));

    expect(getMyCommunityDrafts).toHaveBeenCalledWith('community-1', member.id);
    expect(result).toMatchObject({
      myDrafts: drafts
    });
  });
});

describe('participation actions', () => {
  const event = (user: typeof owner | null) =>
    createEvent(user) as unknown as Parameters<typeof actions.join>[0];

  it('sends visitors to sign in and back to the community', async () => {
    await expect(actions.join(event(null))).rejects.toMatchObject({
      status: 303,
      location: '/login?next=%2Fcommunities%2Fcommunity-1'
    });
    expect(requestCommunityJoin).not.toHaveBeenCalled();
  });

  it('joins as the session user', async () => {
    requestCommunityJoin.mockResolvedValue({ success: true });

    await expect(actions.join(event(member))).resolves.toBeUndefined();
    expect(requestCommunityJoin).toHaveBeenCalledWith('community-1', 'member-1');
  });

  it.each([
    ['ALREADY_PENDING', 409],
    ['COMMUNITY_NOT_FOUND', 404]
  ])('answers %s with %i', async (reason, status) => {
    requestCommunityJoin.mockResolvedValue({ success: false, reason });

    const answer = await Promise.resolve(actions.join(event(member))).catch((thrown) => thrown);
    expect(answer).toMatchObject({ status });
  });

  it('accepts only an invitation that is still pending', async () => {
    getPendingInvitationId.mockResolvedValue(null);
    await expect(actions.acceptInvitation(event(member))).resolves.toMatchObject({ status: 409 });
    expect(acceptCommunityInvitation).not.toHaveBeenCalled();

    getPendingInvitationId.mockResolvedValue('invitation-1');
    acceptCommunityInvitation.mockResolvedValue({ success: true });
    await actions.acceptInvitation(event(member));
    expect(acceptCommunityInvitation).toHaveBeenCalledWith('invitation-1', 'member-1');
  });
});
