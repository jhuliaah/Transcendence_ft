import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import NotificationsLink from './NotificationsLink.svelte';

describe('NotificationsLink', () => {
  it('renders the notifications link without a badge when there are no unread notifications', () => {
    render(NotificationsLink, {
      props: { unreadCount: 0 }
    });

    const link = screen.getByRole('link', { name: 'Avisos' });

    expect(link).toHaveAttribute('href', '/notificacoes');
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('shows the unread notification count', () => {
    render(NotificationsLink, {
      props: { unreadCount: 5 }
    });

    expect(screen.getByRole('link', { name: 'Avisos: 5 não lidos' })).toBeInTheDocument();

    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('limits the displayed count to 99+', () => {
    render(NotificationsLink, {
      props: { unreadCount: 120 }
    });

    expect(screen.getByRole('link', { name: 'Avisos: 120 não lidos' })).toBeInTheDocument();

    expect(screen.getByText('99+')).toBeInTheDocument();
  });

  it('does not display a badge for a negative count', () => {
    render(NotificationsLink, {
      props: { unreadCount: -1 }
    });

    expect(screen.getByRole('link', { name: 'Avisos' })).toBeInTheDocument();
    expect(screen.queryByText('-1')).not.toBeInTheDocument();
  });
});
