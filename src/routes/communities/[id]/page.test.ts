import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import type { CommunityDetails, Participation } from '../../../lib/types/community';

function renderDetails(
  participation: Participation,
  isAuthenticated = true,
  joinPolicy: CommunityDetails['joinPolicy'] = 'APPROVAL'
) {
  const community: CommunityDetails = {
    id: 'c-1',
    name: 'Hortas Urbanas',
    description: 'Gente que planta na cidade.',
    visibility: 'PUBLIC',
    joinPolicy,
    ownerName: 'Maria',
    memberCount: 5,
    createdAt: new Date('2026-11-01T12:00:00Z'),
    participation
  };

  render(Page, {
    params: { id: 'c-1' },
    form: null,
    data: {
      user: null,
      community,
      isAuthenticated,
      canManageJoinRequests: false,
      chat: null,
      myDrafts: [],
      proposals: [],
      openVote: null,
      rules: null,
      requests: [],
      unreadNotificationCount: 0
    }
  });
}

describe('public community page', () => {
  it('shows the community and nothing about its members but the count and the owner', () => {
    renderDetails({ status: 'NONE' });

    expect(screen.getByRole('heading', { level: 1, name: 'Hortas Urbanas' })).toBeTruthy();
    expect(screen.getByText('Gente que planta na cidade.')).toBeTruthy();
    expect(screen.getByText('Maria')).toBeTruthy();
    expect(screen.getByText(/5 membros/)).toBeTruthy();
  });

  it.each([
    ['NONE', 'OPEN', ['Participar da comunidade']],
    ['NONE', 'APPROVAL', ['Pedir para participar']],
    ['REJECTED', 'APPROVAL', ['Pedir para participar']],
    ['REMOVED', 'OPEN', ['Participar da comunidade']],
    ['PENDING_REQUEST', 'APPROVAL', ['Cancelar pedido']],
    ['INVITED', 'APPROVAL', ['Aceitar convite', 'Recusar convite']]
  ] as const)('offers to a %s person in an %s community: %j', (status, joinPolicy, labels) => {
    renderDetails({ status }, true, joinPolicy);

    expect(screen.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual(
      labels
    );
  });

  it('sends visitors to create an account or sign in, and back here', () => {
    renderDetails({ status: 'NONE' }, false);

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link', { name: 'Participar da comunidade' })).toHaveAttribute(
      'href',
      '/cadastro?next=%2Fcommunities%2Fc-1'
    );
    expect(screen.getByRole('link', { name: 'Entre' })).toHaveAttribute(
      'href',
      '/login?next=%2Fcommunities%2Fc-1'
    );
  });
});
