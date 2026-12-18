import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Page from './+page.svelte';

const { invalidateAll } = vi.hoisted(() => ({
  invalidateAll: vi.fn()
}));

vi.mock('$app/navigation', () => ({
  invalidateAll
}));

type TestNotification = {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  resourceType: string;
  resourceId: string;
  communityId: string | null;
  profileId: string | null;
  eventKey: string;
  createdAt: Date;
  readAt: Date | null;
};

const initialNotifications: TestNotification[] = [
  {
    id: 'notification-1',
    userId: 'user-1',
    type: 'COMMUNITY_INVITATION_RECEIVED',
    title: 'Novo convite',
    message: 'Você recebeu um convite para participar de Hortas Urbanas.',
    resourceType: 'COMMUNITY_INVITATION',
    resourceId: 'invitation-1',
    communityId: 'community-1',
    profileId: null,
    eventKey: 'invitation-1-received',
    createdAt: new Date('2026-12-01T14:30:00.000Z'),
    readAt: null
  },
  {
    id: 'notification-2',
    userId: 'user-1',
    type: 'COMMUNITY_SETTINGS_UPDATED',
    title: 'Comunidade atualizada',
    message: 'As configurações de Bicicletada foram atualizadas.',
    resourceType: 'COMMUNITY',
    resourceId: 'community-1',
    communityId: 'community-1',
    profileId: null,
    eventKey: 'community-1-settings-updated',
    createdAt: new Date('2026-12-02T10:00:00.000Z'),
    readAt: new Date('2026-12-02T11:00:00.000Z')
  }
];

function renderPage(notifications: TestNotification[] = initialNotifications) {
  return render(Page, {
    params: {},
    form: undefined,
    data: {
      user: { id: 'user-1', email: 'test@example.com', name: 'Test User' },
      unreadNotificationCount: notifications.filter((item) => item.readAt === null).length,
      notifications
    }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('notifications page', () => {
  it('displays notifications and distinguishes unread from read items', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Notificações' })).toBeInTheDocument();
    expect(screen.getByText('Novo convite')).toBeInTheDocument();
    expect(screen.getByText('Comunidade atualizada')).toBeInTheDocument();

    expect(screen.getByText('Nova')).toBeInTheDocument();
    expect(screen.getByText('Lida')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Marcar como lida: Novo convite' })).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Marcar como lida: Comunidade atualizada' })
    ).not.toBeInTheDocument();
  });

  it('displays an empty state when there are no notifications', () => {
    renderPage([]);

    expect(screen.getByText('Nenhuma notificação')).toBeInTheDocument();
    expect(
      screen.getByText('Quando houver novidades nas suas comunidades, elas aparecerão aqui.')
    ).toBeInTheDocument();

    expect(
      screen.queryByRole('button', { name: 'Marcar todas como lidas' })
    ).not.toBeInTheDocument();
  });

  it('marks one notification as read and invalidates page data', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200
    });

    vi.stubGlobal('fetch', fetchMock);

    renderPage();

    await fireEvent.click(screen.getByRole('button', { name: 'Marcar como lida: Novo convite' }));

    expect(fetchMock).toHaveBeenCalledWith('/notificacoes/notification-1/read', {
      method: 'POST'
    });

    await waitFor(() => {
      expect(screen.queryByText('Nova')).not.toBeInTheDocument();
      expect(screen.getAllByText('Lida')).toHaveLength(2);
    });

    expect(invalidateAll).toHaveBeenCalledOnce();
  });

  it('marks all unread notifications as read', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200
    });

    vi.stubGlobal('fetch', fetchMock);

    renderPage();

    await fireEvent.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }));

    expect(fetchMock).toHaveBeenCalledWith('/notificacoes/read-all', {
      method: 'POST'
    });

    await waitFor(() => {
      expect(screen.queryByText('Nova')).not.toBeInTheDocument();
      expect(screen.getAllByText('Lida')).toHaveLength(2);
    });

    expect(invalidateAll).toHaveBeenCalledOnce();
  });

  it('displays an error when marking one notification as read fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500
      })
    );

    renderPage();

    await fireEvent.click(screen.getByRole('button', { name: 'Marcar como lida: Novo convite' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível atualizar a notificação. Tente novamente.'
    );

    expect(screen.getByText('Nova')).toBeInTheDocument();
    expect(invalidateAll).not.toHaveBeenCalled();
  });

  it('displays an error when marking all notifications as read fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500
      })
    );

    renderPage();

    await fireEvent.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível atualizar as notificações. Tente novamente.'
    );

    expect(screen.getByText('Nova')).toBeInTheDocument();
    expect(invalidateAll).not.toHaveBeenCalled();
  });

  it('displays a connection error when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    renderPage();

    await fireEvent.click(screen.getByRole('button', { name: 'Marcar como lida: Novo convite' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível atualizar a notificação. Tente novamente.'
    );
  });

  it('does not show the mark-all action when every notification is already read', () => {
    const readNotifications = initialNotifications.map((notification) => ({
      ...notification,
      readAt: notification.readAt ?? new Date('2026-12-03T10:00:00.000Z')
    }));

    renderPage(readNotifications);

    expect(
      screen.queryByRole('button', { name: 'Marcar todas como lidas' })
    ).not.toBeInTheDocument();
  });

  it('displays links to accessible communities', () => {
    renderPage();

    expect(screen.getByRole('link', { name: 'Ver comunidade: Novo convite' })).toHaveAttribute(
      'href',
      '/communities/community-1'
    );

    expect(
      screen.getByRole('link', { name: 'Ver comunidade: Comunidade atualizada' })
    ).toHaveAttribute('href', '/communities/community-1');
  });

  it('does not display a link when the community is unavailable', () => {
    const notificationsWithoutDestination = initialNotifications.map((notification) => ({
      ...notification,
      communityId: null
    }));

    renderPage(notificationsWithoutDestination);

    expect(screen.queryByRole('link', { name: /Ver comunidade/ })).not.toBeInTheDocument();

    expect(screen.getByText('Novo convite')).toBeInTheDocument();
    expect(screen.getByText('Comunidade atualizada')).toBeInTheDocument();
  });

  it('links a friendship notification to the profile of the other person', () => {
    renderPage([
      {
        ...initialNotifications[0],
        id: 'notification-3',
        type: 'FRIEND_REQUEST',
        title: 'Novo pedido de amizade',
        message: 'Ana quer ser seu amigo no Arenium.',
        resourceType: 'USER',
        resourceId: 'user-2',
        communityId: null,
        profileId: 'user-2'
      }
    ]);

    expect(
      screen.getByRole('link', { name: 'Ver perfil: Novo pedido de amizade' })
    ).toHaveAttribute('href', '/perfil/user-2');
    expect(screen.queryByRole('link', { name: /Ver comunidade/ })).not.toBeInTheDocument();
  });
});
