import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import type { CommunityDetails, Participation } from '../../../lib/types/community';

function renderDetails(participation: Participation, isAuthenticated = true) {
  const community: CommunityDetails = {
    id: 'c-1',
    name: 'Hortas Urbanas',
    description: 'Gente que planta na cidade.',
    visibility: 'PUBLIC',
    joinPolicy: 'APPROVAL',
    ownerName: 'Maria',
    memberCount: 5,
    createdAt: new Date('2026-11-01T12:00:00Z'),
    participation
  };

  render(Page, {
    params: { id: 'c-1' },
    form: undefined,
    data: {
      user: null,
      community,
      isAuthenticated,
      canManageJoinRequests: false,
      chat: null,
      myDrafts: [],
      requests: [],
      unreadNotificationCount: 0
    }
  });
}

describe('community details page', () => {
  it('shows the basic community information', () => {
    renderDetails({ status: 'MEMBER', role: 'OWNER' });

    expect(screen.getByRole('heading', { level: 1, name: 'Hortas Urbanas' })).toBeTruthy();
    expect(screen.getByText('Gente que planta na cidade.')).toBeTruthy();
    expect(screen.getByText('Maria')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    // Um no rótulo do campo e outro no selo de participação.
    expect(screen.getAllByText('Proprietário')).toHaveLength(2);
  });

  it.each([
    [{ status: 'PENDING_REQUEST' } as const, 'Pedido pendente'],
    [{ status: 'INVITED' } as const, 'Convidado'],
    [{ status: 'REJECTED' } as const, 'Pedido recusado'],
    [{ status: 'REMOVED' } as const, 'Removido']
  ])('shows the %o participation as "%s"', (participation, label) => {
    renderDetails(participation);

    expect(screen.getByText(label)).toBeTruthy();
  });

  it('tells an authenticated user without any link that they do not participate', () => {
    renderDetails({ status: 'NONE' });

    expect(screen.getByText('Você não participa desta comunidade.')).toBeTruthy();
  });

  it('asks anonymous visitors to log in instead', () => {
    renderDetails({ status: 'NONE' }, false);

    expect(screen.queryByText('Você não participa desta comunidade.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Entre' })).toBeTruthy();
  });
});
