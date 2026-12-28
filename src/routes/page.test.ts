import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';
import type { PageProps } from './$types';

const horta = {
  id: 'c-1',
  name: 'Horta da Vila',
  description: 'Gente que planta.',
  memberCount: 1,
  participation: { status: 'NONE' as const }
};

function renderHome(overrides: Partial<PageProps['data']> = {}) {
  render(Page, {
    params: {},
    form: undefined,
    data: {
      user: null,
      unreadNotificationCount: 0,
      query: '',
      conversations: [],
      pendingVote: null,
      communities: [horta],
      hasMore: false,
      ...overrides
    }
  });
}

const ana = { id: 'u-1', email: 'ana@example.com', name: 'Ana' };

describe('home page for visitors', () => {
  it('explains the app and lists public communities', () => {
    renderHome();

    expect(screen.getByRole('heading', { level: 1, name: /Sua comunidade decide/ })).toBeTruthy();
    for (const name of [
      'Para que serve um projeto',
      'Da ideia ao trabalho feito',
      'Comunidades públicas',
      'Projeto por projeto, a comunidade se administra'
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: /Horta da Vila/ }).getAttribute('href')).toBe(
      '/communities/c-1'
    );
    expect(screen.getAllByRole('link', { name: 'Criar conta' })).toHaveLength(2);
  });

  it('keeps the search text and says when nothing was found', () => {
    renderHome({ query: 'xadrez', communities: [] });

    expect(screen.getByRole('searchbox')).toHaveValue('xadrez');
    expect(screen.getByRole('status').textContent).toContain(
      'Nenhuma comunidade encontrada com esse nome.'
    );
  });
});

describe('home page for members', () => {
  it('shows their communities with the latest message', () => {
    renderHome({
      user: ana,
      conversations: [
        {
          id: 'c-2',
          name: 'Cineclube',
          unreadCount: 2,
          lastMessage: {
            content: 'Até sábado!',
            createdAt: new Date(),
            authorId: 'u-1',
            authorName: 'Ana'
          }
        }
      ]
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Início' })).toBeTruthy();
    expect(screen.getByText('Você: Até sábado!')).toBeTruthy();
    expect(screen.getByText('2 novas')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Conheça outras comunidades' })).toBeTruthy();
  });

  it('invites who has no community yet', () => {
    renderHome({ user: ana });

    expect(screen.getByText(/Você ainda não participa de nenhuma comunidade/)).toBeTruthy();
  });
});
