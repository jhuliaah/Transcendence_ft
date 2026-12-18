<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import Icon from '../../lib/components/ui/Icon.svelte';
  import Button from '../../lib/components/ui/Button.svelte';
  import Badge from '../../lib/components/ui/Badge.svelte';
  import Card from '../../lib/components/ui/Card.svelte';
  import Alert from '../../lib/components/ui/Alert.svelte';
  import EmptyState from '../../lib/components/ui/EmptyState.svelte';

  let { data }: PageProps = $props();
  let notifications = $derived(data.notifications);
  let isProcessing = $state(false);
  let errorMessage = $state('');

  const unreadCount = $derived(
    notifications.filter((notification) => notification.readAt === null).length
  );

  function formatDate(date: Date | string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(date)
    );
  }

  async function markAsRead(notificationId: string) {
    if (isProcessing) return;

    isProcessing = true;
    errorMessage = '';

    try {
      const response = await fetch(`/notificacoes/${notificationId}/read`, { method: 'POST' });

      if (!response.ok) {
        throw new Error('Não foi possível atualizar a notificação.');
      }

      const readAt = new Date();

      notifications = notifications.map((notification) =>
        notification.id === notificationId ? { ...notification, readAt } : notification
      );

      await invalidateAll();
    } catch {
      errorMessage = 'Não foi possível atualizar a notificação. Tente novamente.';
    } finally {
      isProcessing = false;
    }
  }

  async function markAllAsRead() {
    if (isProcessing || unreadCount === 0) return;

    isProcessing = true;
    errorMessage = '';

    try {
      const response = await fetch('/notificacoes/read-all', { method: 'POST' });

      if (!response.ok) {
        throw new Error('Não foi possível atualizar as notificações.');
      }

      const readAt = new Date();

      notifications = notifications.map((notification) => ({
        ...notification,
        readAt: notification.readAt ?? readAt
      }));

      await invalidateAll();
    } catch {
      errorMessage = 'Não foi possível atualizar as notificações. Tente novamente.';
    } finally {
      isProcessing = false;
    }
  }
</script>

<svelte:head>
  <title>Notificações | Arenium</title>
  <meta name="description" content="Consulte suas notificações e atualizações nas comunidades." />
</svelte:head>

<main class="mx-auto max-w-5xl px-5 py-8 md:px-6">
  <header class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <h1 class="text-display font-extrabold text-navy-900">Notificações</h1>
      <p class="mt-1 text-sm text-gray-600">Acompanhe as atividades das suas comunidades.</p>
    </div>

    {#if unreadCount > 0}
      <Button
        variant="secondary"
        size="sm"
        onclick={markAllAsRead}
        disabled={isProcessing}
        loading={isProcessing}
      >
        <Icon name="check" size={17} />
        Marcar todas como lidas
      </Button>
    {/if}
  </header>

  {#if errorMessage}
    <Alert tone="danger" class="mb-5">
      {errorMessage}
    </Alert>
  {/if}

  <Card as="section" padding="none" aria-label="Lista de notificações" class="overflow-hidden">
    {#if notifications.length === 0}
      <EmptyState
        icon="bell"
        title="Nenhuma notificação"
        description="Quando houver novidades nas suas comunidades, elas aparecerão aqui."
        class="py-14"
      />
    {:else}
      <ul class="divide-y divide-line">
        {#each notifications as notification (notification.id)}
          <li
            class="flex items-start gap-4 px-5 py-5 transition {notification.readAt === null
              ? 'bg-blue-50/60'
              : 'bg-white'}"
          >
            <div
              class="mt-1 flex size-10 shrink-0 items-center justify-center rounded-full {notification.readAt ===
              null
                ? 'bg-blue-100 text-blue-800'
                : 'bg-surface-2 text-gray-600'}"
            >
              <Icon name="bell" size={19} />
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-bold text-navy-900">{notification.title}</h2>

                {#if notification.readAt === null}
                  <Badge tone="info">Nova</Badge>
                {/if}
              </div>

              <p class="mt-1 text-sm leading-relaxed text-gray-600">
                {notification.message}
              </p>

              {#if notification.communityId}
                <a
                  href={resolve('/communities/[id]', { id: notification.communityId })}
                  aria-label={`Ver comunidade: ${notification.title}`}
                  class="mt-2 inline-flex items-center gap-1 text-sm font-bold text-blue-800 hover:underline"
                >
                  Ver comunidade
                  <span aria-hidden="true">→</span>
                </a>
              {/if}

              {#if notification.profileId}
                <a
                  href={resolve('/perfil/[id]', { id: notification.profileId })}
                  aria-label={`Ver perfil: ${notification.title}`}
                  class="mt-2 inline-flex items-center gap-1 text-sm font-bold text-blue-800 hover:underline"
                >
                  Ver perfil
                  <span aria-hidden="true">→</span>
                </a>
              {/if}

              <p class="mt-2 text-xs text-gray-500">
                {formatDate(notification.createdAt)}
              </p>
            </div>

            {#if notification.readAt === null}
              <Button
                variant="ghost"
                size="xs"
                onclick={() => markAsRead(notification.id)}
                disabled={isProcessing}
                loading={isProcessing}
                aria-label={`Marcar como lida: ${notification.title}`}
                class="shrink-0"
              >
                Marcar como lida
              </Button>
            {:else}
              <Badge tone="neutral" class="shrink-0">Lida</Badge>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </Card>
</main>
