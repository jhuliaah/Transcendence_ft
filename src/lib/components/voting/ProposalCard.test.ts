import { render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ProposalCard from './ProposalCard.svelte';
import type { ProposalContent } from '#lib/governance/events.ts';
import type { ProposalView } from '#lib/voting/view.ts';

const proposal: ProposalContent = {
  type: 'project',
  projectId: 'p1',
  title: 'Site da cooperativa',
  description: 'Descrição do projeto.',
  communityShare: 10,
  tasks: [
    { title: 'Backend', description: 'a', stack: 'Node', capacity: 2, share: 45 },
    // Same title as the one above: the page must not break.
    { title: 'Backend', description: 'b', stack: 'Node', capacity: 1, share: 45 }
  ],
  rules: {
    quorumPercent: 50,
    approvalPercent: 50,
    votingDays: 7,
    minCommunityShare: 0,
    whoCanVote: 'ALL_MEMBERS',
    minMemberDays: 0,
    text: ''
  },
  closesAt: '2026-12-30T10:00:00.000Z'
};

const view: ProposalView = {
  proposalId: 'prop1',
  eventId: 'event1',
  projectId: 'p1',
  content: '{}',
  authorId: 'author',
  status: 'OPEN',
  closesAt: new Date('2026-12-30T10:00:00.000Z'),
  closedAt: null,
  eligible: 3,
  yes: 1,
  no: 0,
  requiredVotes: 2,
  canVote: true,
  myVote: null,
  votes: []
};

const props = {
  communityId: 'c1',
  eventId: 'event1',
  authorName: 'Ana',
  proposal,
  view,
  memberNames: { author: 'Ana' },
  now: new Date('2026-12-20T10:00:00.000Z')
};

describe('ProposalCard', () => {
  it('shows a project with two tasks of the same title', () => {
    render(ProposalCard, props);

    expect(screen.getAllByText('Backend')).toHaveLength(2);
    expect(screen.getByText('Site da cooperativa')).toBeTruthy();
  });

  it('offers the vote only to who may vote and has not voted yet', () => {
    const { unmount } = render(ProposalCard, props);
    expect(screen.getByText('Sim')).toBeTruthy();
    unmount();

    render(ProposalCard, { ...props, view: { ...view, canVote: false } });
    expect(screen.queryByText('Sim')).toBeNull();
  });

  it('lets people reply to the proposal', async () => {
    const onReply = vi.fn();
    render(ProposalCard, { ...props, onReply });

    screen.getByTestId('reply-to-proposal').click();

    expect(onReply).toHaveBeenCalledWith('event1', 'Site da cooperativa');
  });
});
