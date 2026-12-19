import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Page from './+page.svelte';

type Person = { id: string; name: string | null; avatarUrl: string | null; since: Date };
type Community = { id: string; initial: string; name: string; role: string };

function renderProfile(
  name: string | null = 'Test User',
  {
    friends = [],
    friendRequests = [],
    communities = [],
    emailNotifications = true
  }: {
    friends?: Person[];
    friendRequests?: Person[];
    communities?: Community[];
    emailNotifications?: boolean;
  } = {}
) {
  render(Page, {
    params: {},
    form: null,
    data: {
      user: {
        id: 'user-1',
        email: 'test@example.com',
        name
      },
      communities,
      friends,
      friendRequests,
      emailNotifications,
      unreadNotificationCount: 0
    }
  });
}

describe('profile page', () => {
  it('shows the authenticated user name and email', () => {
    renderProfile();

    expect(screen.getByRole('heading', { name: 'Test User' })).toBeTruthy();
    expect(screen.getByText('test@example.com')).toBeTruthy();
  });

  it('falls back to the email and shows the empty communities state', () => {
    renderProfile(null);

    expect(screen.getByRole('heading', { name: 'test@example.com' })).toBeTruthy();
    expect(screen.getByText('Você ainda não participa de nenhuma comunidade.')).toBeTruthy();
  });

  it('shows the saved email preference and offers the opposite', () => {
    renderProfile(undefined, { emailNotifications: false });

    const toggle = screen.getByRole('switch', { name: 'Avisos por e-mail' });

    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle.closest('form')?.querySelector('input')).toHaveValue('true');
  });

  it('leads from the settings to the notifications and the legal pages', () => {
    renderProfile();

    for (const [name, href] of [
      ['Avisos', '/notificacoes'],
      ['Política de Privacidade', '/privacidade'],
      ['Termos de Serviço', '/termos']
    ]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('shows the empty friends state and no requests section', () => {
    renderProfile();

    expect(screen.getByRole('heading', { name: 'Amigos (0)' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Pedidos de amizade/ })).toBeNull();
  });

  it('lists friends with a link to their profile and pending requests with answers', () => {
    const since = new Date('2026-12-18T10:00:00Z');

    renderProfile('Test User', {
      friends: [{ id: 'friend-1', name: 'Bia', avatarUrl: null, since }],
      friendRequests: [{ id: 'asker-1', name: 'Caio', avatarUrl: null, since }]
    });

    expect(screen.getByRole('link', { name: /Bia/ }).getAttribute('href')).toBe('/perfil/friend-1');
    expect(screen.getByRole('heading', { name: 'Pedidos de amizade (1)' })).toBeTruthy();

    const accept = screen.getByRole('button', { name: 'Aceitar pedido de Caio' }).closest('form');
    expect(accept?.getAttribute('action')).toBe('?/acceptFriend');
    expect(accept?.querySelector('input[name="userId"]')?.getAttribute('value')).toBe('asker-1');
    expect(
      screen
        .getByRole('button', { name: 'Recusar pedido de Caio' })
        .closest('form')
        ?.getAttribute('action')
    ).toBe('?/rejectFriend');
  });

  it('lists the communities with the role and a link to each one', () => {
    renderProfile('Test User', {
      communities: [{ id: 'community-1', initial: 'H', name: 'Horta', role: 'Proprietário' }]
    });

    const link = screen.getByRole('link', { name: /Horta/ });
    expect(link.getAttribute('href')).toBe('/communities/community-1');
    expect(link.textContent).toContain('Proprietário');
    expect(screen.queryByText('Você ainda não participa de nenhuma comunidade.')).toBeNull();
  });
});
