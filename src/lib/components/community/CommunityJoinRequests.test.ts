import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CommunityJoinRequests from './CommunityJoinRequests.svelte';

const initialRequests = [
  {
    id: 'request-1',
    createdAt: new Date('2026-12-01T14:30:00.000Z'),
    user: {
      id: 'user-1',
      name: 'Ana Silva',
      avatarUrl: null
    }
  },
  {
    id: 'request-2',
    createdAt: new Date('2026-12-02T10:00:00.000Z'),
    user: {
      id: 'user-2',
      name: null,
      avatarUrl: 'https://example.com/avatar.png'
    }
  }
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CommunityJoinRequests', () => {
  it('displays pending requests and their count', () => {
    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    expect(screen.getByText('Solicitações para entrar')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getByText('Usuário')).toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Aprovar' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Recusar' })).toHaveLength(2);
  });

  it('displays an empty state when there are no pending requests', () => {
    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests: []
      }
    });

    expect(screen.getByText('Não há solicitações pendentes.')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('shows requests when refreshed page data updates its props', async () => {
    const { rerender } = render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests: []
      }
    });

    expect(screen.getByText('Não há solicitações pendentes.')).toBeInTheDocument();

    await rerender({
      communityId: 'community-1',
      initialRequests: [initialRequests[0]]
    });

    expect(screen.getByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('approves a request and removes it from the list', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 204
    });

    vi.stubGlobal('fetch', fetchMock);

    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    await fireEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0]);

    expect(fetchMock).toHaveBeenCalledWith(
      '/communities/community-1/join-requests/request-1/approve',
      { method: 'POST' }
    );

    await waitFor(() => {
      expect(screen.queryByText('Ana Silva')).not.toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
    });
  });

  it('rejects a request and removes it from the list', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 204
    });

    vi.stubGlobal('fetch', fetchMock);

    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    await fireEvent.click(screen.getAllByRole('button', { name: 'Recusar' })[0]);

    expect(fetchMock).toHaveBeenCalledWith(
      '/communities/community-1/join-requests/request-1/reject',
      { method: 'POST' }
    );

    await waitFor(() => {
      expect(screen.queryByText('Ana Silva')).not.toBeInTheDocument();
      expect(screen.getByText('1')).toBeInTheDocument();
    });
  });

  it('displays a permission error when the server returns 403', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403
      })
    );

    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    await fireEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Você não tem permissão para decidir esta solicitação.'
    );

    expect(screen.getByText('Ana Silva')).toBeInTheDocument();
  });

  it('displays an error when the request was already processed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409
      })
    );

    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    await fireEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esta solicitação já foi processada.'
    );
  });

  it('displays a connection error when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    await fireEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent('Erro de conexão. Tente novamente.');
  });

  it('disables the action buttons while a request is being processed', async () => {
    let resolveFetch!: (value: { ok: boolean; status: number }) => void;

    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    vi.stubGlobal('fetch', fetchMock);

    render(CommunityJoinRequests, {
      props: {
        communityId: 'community-1',
        initialRequests
      }
    });

    await fireEvent.click(screen.getAllByRole('button', { name: 'Aprovar' })[0]);

    expect(screen.getByRole('button', { name: 'Processando...' })).toBeDisabled();

    for (const button of screen.getAllByRole('button', { name: 'Recusar' })) {
      expect(button).toBeDisabled();
    }

    resolveFetch({ ok: true, status: 204 });

    await waitFor(() => {
      expect(screen.queryByText('Ana Silva')).not.toBeInTheDocument();
    });
  });
});
