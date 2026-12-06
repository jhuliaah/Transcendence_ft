<script lang="ts">
  import { untrack } from 'svelte';
  type JoinRequest = {
    id: string;
    createdAt: Date;
    user: {
      id: string;
      name: string | null;
      avatarUrl: string | null;
    };
  };

  let {
    communityId,
    initialRequests
  }: {
    communityId: string;
    initialRequests: JoinRequest[];
  } = $props();

  let requests = $state<JoinRequest[]>(untrack(() => initialRequests));
  let pendingRequestId = $state<string | null>(null);
  let errorMessage = $state('');

  function getInitial(name: string | null): string {
    return (name || '?').charAt(0).toUpperCase();
  }

  function formatRequestedAt(date: Date): string {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(date));
  }

  async function decideRequest(requestId: string, action: 'approve' | 'reject') {
    if (pendingRequestId) return;

    pendingRequestId = requestId;
    errorMessage = '';

    try {
      const response = await fetch(
        `/communities/${communityId}/join-requests/${requestId}/${action}`,
        { method: 'POST' }
      );

      if (!response.ok) {
        if (response.status === 403) {
          errorMessage = 'Você não tem permissão para decidir esta solicitação.';
        } else if (response.status === 404) {
          errorMessage = 'A solicitação ou comunidade não foi encontrada.';
        } else if (response.status === 409) {
          errorMessage = 'Esta solicitação já foi processada.';
        } else {
          errorMessage = 'Não foi possível processar a solicitação.';
        }

        return;
      }

      requests = requests.filter((request) => request.id !== requestId);
    } catch {
      errorMessage = 'Erro de conexão. Tente novamente.';
    } finally {
      pendingRequestId = null;
    }
  }
</script>

<section class="requests-section" aria-labelledby="requests-title">
  <header class="section-header">
    <h2 id="requests-title">Solicitações para entrar</h2>
    <span class="request-count">{requests.length}</span>
  </header>

  {#if errorMessage}
    <p class="error-message" role="alert">{errorMessage}</p>
  {/if}

  {#if requests.length > 0}
    <div class="requests-list">
      {#each requests as request (request.id)}
        {@const displayName = request.user.name || 'Usuário'}
        <article class="request-card">
          <div class="request-info">
            {#if request.user.avatarUrl}
              <img class="avatar" src={request.user.avatarUrl} alt="" />
            {:else}
              <span class="avatar avatar-fallback" aria-hidden="true">
                {getInitial(request.user.name)}
              </span>
            {/if}

            <span class="user-details">
              <span class="user-name">{displayName}</span>
              <span class="request-date">
                Solicitou em {formatRequestedAt(request.createdAt)}
              </span>
            </span>
          </div>

          <div class="request-actions">
            <button
              class="approve-button"
              disabled={pendingRequestId !== null}
              onclick={() => decideRequest(request.id, 'approve')}
            >
              {pendingRequestId === request.id ? 'Processando...' : 'Aprovar'}
            </button>

            <button
              class="reject-button"
              disabled={pendingRequestId !== null}
              onclick={() => decideRequest(request.id, 'reject')}
            >
              Recusar
            </button>
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <p class="empty-state">Não há solicitações pendentes.</p>
  {/if}
</section>

<style>
  .requests-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .section-header h2 {
    margin: 0;
    color: #001a32;
    font-size: 18px;
    font-weight: 800;
  }

  .request-count {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    border-radius: 14px;
    background: #001a32;
    color: #f9edd7;
    font-size: 13px;
    font-weight: 800;
  }

  .requests-list {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 16px;
    background: #fffbfc;
  }

  .request-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 16px;
    border-bottom: 1px solid rgb(0 26 50 / 8%);
  }

  .request-card:last-child {
    border-bottom: none;
  }

  .request-info {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: 12px;
  }

  .avatar {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border: 2px solid #cf9612;
    border-radius: 50%;
    object-fit: cover;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #001a32;
    color: #cf9612;
    font-size: 18px;
    font-weight: 800;
  }

  .user-details {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 3px;
  }

  .user-name {
    overflow: hidden;
    color: #001a32;
    font-size: 14px;
    font-weight: 800;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .request-date {
    color: #4a5c6e;
    font-size: 12px;
  }

  .request-actions {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
  }

  .request-actions button {
    padding: 8px 12px;
    border: none;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .request-actions button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .approve-button {
    background: #001a32;
    color: #f9edd7;
  }

  .approve-button:hover:not(:disabled) {
    background: #092e4c;
  }

  .reject-button {
    background: #fee2e2;
    color: #991b1b;
  }

  .reject-button:hover:not(:disabled) {
    background: #fecaca;
  }

  .error-message {
    margin: 0;
    padding: 12px 16px;
    border-radius: 12px;
    background: #fee2e2;
    color: #991b1b;
    font-size: 13px;
  }

  .empty-state {
    margin: 0;
    padding: 20px 16px;
    border-radius: 16px;
    background: #fffbfc;
    color: #4a5c6e;
    font-size: 14px;
    text-align: center;
  }

  @media (max-width: 600px) {
    .request-card {
      align-items: flex-start;
      flex-direction: column;
    }

    .request-actions {
      width: 100%;
    }

    .request-actions button {
      flex: 1;
    }
  }
</style>
