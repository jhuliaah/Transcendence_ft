import { beforeEach, describe, expect, it, vi } from 'vitest';

const PROPOSAL_ID = 'cmproposal00000000000001';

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

const { castVote, announceEvents, closeDueProposals, listProposalViews } = vi.hoisted(() => ({
  castVote: vi.fn(),
  announceEvents: vi.fn(),
  closeDueProposals: vi.fn(async () => []),
  listProposalViews: vi.fn(async () => [])
}));

vi.mock('../../../lib/server/services/voting', () => ({
  castVote,
  closeDueProposals,
  listProposalViews
}));

vi.mock('../../../lib/server/chat/announce', () => ({
  announceEvents
}));

// The rules come from the database: the defaults are enough for these tests.
vi.mock('../../../lib/server/db', () => ({ getPrisma: () => ({}) }));
const { getOpenVotePreview } = vi.hoisted(() => ({ getOpenVotePreview: vi.fn() }));
vi.mock('../../../lib/server/services/vote-previews', () => ({ getOpenVotePreview }));
vi.mock('../../../lib/server/services/current-ruleset', async () => {
  const { DEFAULT_RULESET } = await import('../../../lib/governance/ruleset');

  return { getCurrentRuleset: vi.fn().mockResolvedValue(DEFAULT_RULESET) };
});

import { actions, load } from './+page.server';
import { DEFAULT_RULESET } from '../../../lib/governance/ruleset';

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
    locals: { user: currentUser },
    depends: vi.fn()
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
      { id: 'member-1', name: null, avatarUrl: null, role: 'MEMBER', joinedAt: null },
      { id: 'owner-1', name: 'Owner', avatarUrl: '/avatars/owner-1', role: 'OWNER', joinedAt: null }
    ]
  });
  getMyCommunityDrafts.mockResolvedValue([]);
});

function chatFor(userId: string, removable: { owner: boolean; member: boolean }) {
  return {
    userId,
    memberNames: { 'owner-1': 'Owner', 'member-1': 'Membro' },
    members: [
      {
        id: 'owner-1',
        name: 'Owner',
        avatarUrl: '/avatars/owner-1',
        role: 'OWNER',
        removable: removable.owner
      },
      { id: 'member-1', name: null, avatarUrl: null, role: 'MEMBER', removable: removable.member }
    ],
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
      chat: chatFor(currentUser.id, { owner: false, member: true }),
      myDrafts: [],
      proposals: [],
      openVote: null,
      rules: DEFAULT_RULESET,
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
      chat: chatFor(member.id, { owner: false, member: false }),
      myDrafts: [],
      proposals: [],
      openVote: null,
      rules: DEFAULT_RULESET,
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
      proposals: [],
      openVote: null,
      rules: null,
      isAuthenticated: false,
      canManageJoinRequests: false,
      requests: []
    });
  });

  it('shows the open voting of a public community to who is not a member', async () => {
    const community = {
      id: 'community-1',
      name: 'Community',
      visibility: 'PUBLIC',
      participation: { status: 'NONE' }
    };
    const openVote = { proposalId: 'p-1', title: 'Canteiro novo' };

    getCommunityDetails.mockResolvedValue({ success: true, community });
    getOpenVotePreview.mockResolvedValue(openVote);

    expect(await load(createEvent(null))).toMatchObject({ chat: null, openVote });
    expect(getOpenVotePreview).toHaveBeenCalledWith('community-1');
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

describe('vote action', () => {
  const voteEvent = (user: typeof owner | null, fields: Record<string, string>) =>
    ({
      ...createEvent(user),
      request: { formData: async () => new URLSearchParams(fields) }
    }) as unknown as Parameters<typeof actions.vote>[0];

  it('sends visitors to sign in', async () => {
    await expect(
      actions.vote(voteEvent(null, { proposalId: PROPOSAL_ID, choice: 'yes' }))
    ).rejects.toMatchObject({
      status: 303
    });
    expect(castVote).not.toHaveBeenCalled();
  });

  it('answers that there is no such voting for a proposal id that is not an id', async () => {
    const answer = await actions.vote(voteEvent(member, { proposalId: 'p1', choice: 'yes' }));

    expect(answer).toMatchObject({ status: 404, data: { vote: { proposalId: 'p1' } } });
    expect(castVote).not.toHaveBeenCalled();
  });

  it('votes as the session user and announces what was written', async () => {
    const events = [{ id: 'e1' }];
    castVote.mockResolvedValue({ success: true, events, closed: null });

    const answer = await actions.vote(
      voteEvent(member, { proposalId: PROPOSAL_ID, choice: 'yes' })
    );

    expect(castVote).toHaveBeenCalledWith(PROPOSAL_ID, member.id, { choice: 'yes' }, 'community-1');
    expect(announceEvents).toHaveBeenCalledWith('community-1', events);
    expect(answer).toMatchObject({ vote: { proposalId: PROPOSAL_ID, message: null } });
  });

  it('passes the objection and the comment of a No, and ignores a forged author', async () => {
    castVote.mockResolvedValue({ success: true, events: [], closed: null });

    await actions.vote(
      voteEvent(member, {
        proposalId: PROPOSAL_ID,
        choice: 'no',
        objection: 'veto',
        comment: 'Não concordo.',
        userId: 'someone-else'
      })
    );

    expect(castVote).toHaveBeenCalledWith(
      PROPOSAL_ID,
      member.id,
      { choice: 'no', objection: 'veto', comment: 'Não concordo.' },
      'community-1'
    );
  });

  it.each([
    ['INVALID_INPUT', 400],
    ['PROPOSAL_NOT_FOUND', 404],
    ['NOT_ELIGIBLE', 403],
    ['NOT_ACTIVE_MEMBER', 403],
    ['ALREADY_VOTED', 409],
    ['CLOSED', 409]
  ])('answers %s with %i and a message', async (reason, status) => {
    castVote.mockResolvedValue({ success: false, reason });

    const answer = await actions.vote(
      voteEvent(member, { proposalId: PROPOSAL_ID, choice: 'yes' })
    );

    expect(answer).toMatchObject({ status, data: { vote: { proposalId: PROPOSAL_ID } } });
  });

  it('announces the result written when the deadline had already passed', async () => {
    const events = [{ id: 'result' }];
    castVote.mockResolvedValue({ success: false, reason: 'CLOSED', events });

    await actions.vote(voteEvent(member, { proposalId: PROPOSAL_ID, choice: 'yes' }));

    expect(announceEvents).toHaveBeenCalledWith('community-1', events);
  });
});
