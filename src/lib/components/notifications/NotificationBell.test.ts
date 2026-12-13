import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import NotificationBell from './NotificationBell.svelte';

describe('NotificationBell', () => {
  it('renders the notifications link without a badge when there are no unread notifications', () => {
    render(NotificationBell, {
      props: { unreadCount: 0 }
    });

    const link = screen.getByRole('link', { name: 'Notificações' });

    expect(link).toHaveAttribute('href', '/notificacoes');
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('shows the unread notification count', () => {
    render(NotificationBell, {
      props: { unreadCount: 5 }
    });

    expect(screen.getByRole('link', { name: 'Notificações: 5 não lidas' })).toBeInTheDocument();

    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('limits the displayed count to 99+', () => {
    render(NotificationBell, {
      props: { unreadCount: 120 }
    });

    expect(screen.getByRole('link', { name: 'Notificações: 120 não lidas' })).toBeInTheDocument();

    expect(screen.getByText('99+')).toBeInTheDocument();
  });

  it('does not display a badge for a negative count', () => {
    render(NotificationBell, {
      props: { unreadCount: -1 }
    });

    expect(screen.getByRole('link', { name: 'Notificações' })).toBeInTheDocument();
    expect(screen.queryByText('-1')).not.toBeInTheDocument();
  });
});
