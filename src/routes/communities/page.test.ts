import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import type { CommunityListItem } from '../../lib/types/community';

function renderList(communities: CommunityListItem[], isAuthenticated = true) {
  render(Page, {
    params: {},
    form: undefined,
    data: {
      user: null,
      communities,
      unreadNotificationCount: 0,
      isAuthenticated,
      total: communities.length,
      page: 1,
      pageCount: 1,
      search: { q: '', entry: 'all', mine: 'all', sort: 'recent', page: 1 }
    }
  });
}

describe('communities page', () => {
  it('lists communities with name, description, member count and participation', () => {
    renderList([
      {
        id: 'c-1',
        name: 'Hortas Urbanas',
        description: 'Gente que planta na cidade.',
        memberCount: 1,
        participation: { status: 'MEMBER', role: 'OWNER' }
      },
      {
        id: 'c-2',
        name: 'Bicicletada',
        description: null,
        memberCount: 4,
        participation: { status: 'NONE' }
      }
    ]);

    expect(screen.getByRole('heading', { name: 'Hortas Urbanas' })).toBeTruthy();
    expect(screen.getByText('Gente que planta na cidade.')).toBeTruthy();
    expect(screen.getByText('1 membro')).toBeTruthy();
    expect(screen.getByText('4 membros')).toBeTruthy();
    expect(screen.getByText('Proprietário')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Hortas Urbanas/ }).getAttribute('href')).toBe(
      '/communities/c-1'
    );
  });

  it('shows an empty state and hides the create button for visitors', () => {
    renderList([], false);

    expect(screen.getByText('Ainda não há comunidades públicas.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Criar comunidade' })).toBeNull();
  });
});
