<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { ChatStore } from '#lib/chat/chat-store.svelte.ts';
  import { MAX_CONTENT_CHARS } from '#lib/chat/limits.ts';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';

  interface Props {
    communityId: string;
    userId: string;
    // userId -> display name of the active members.
    memberNames: Record<string, string>;
  }

  let { communityId, userId, memberNames }: Props = $props();

  // svelte-ignore state_referenced_locally
  const chat = new ChatStore(communityId, userId);

  let draft = $state('');
  let list: HTMLOListElement | undefined = $state();

  const statusLabel = $derived(
    {
      idle: 'Desconectado',
      connecting: 'Conectando…',
      loading_history: 'Carregando mensagens…',
      live: 'Ao vivo',
      offline: 'Sem conexão'
    }[chat.status]
  );

  const timeFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  function authorName(authorId: string): string {
    if (authorId === userId) return 'Você';
    // Unknown: left the community, or joined after this page loaded.
    return memberNames[authorId] ?? 'Membro';
  }

  function send() {
    if (chat.sendChatMessage(draft).ok) draft = '';
  }

  function onKeydown(event: KeyboardEvent) {
    // Enter sends; Shift+Enter breaks the line.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  // Keep the newest message in view.
  $effect(() => {
    void chat.events.length;
    void chat.pending.length;
    tick().then(() => list?.lastElementChild?.scrollIntoView({ block: 'end' }));
  });

  onMount(() => chat.connectChat());
  onDestroy(() => chat.disconnectChat());
</script>

<section aria-labelledby="chat-title" class="rounded-2xl border border-line bg-white p-6 md:p-8">
  <div class="flex items-center justify-between gap-3">
    <h2 id="chat-title" class="text-xl font-extrabold text-navy-900">Chat</h2>
    <span class="text-sm text-gray-600" data-testid="chat-status" data-status={chat.status}>
      {statusLabel}
    </span>
  </div>

  <ol
    bind:this={list}
    aria-live="polite"
    aria-label="Mensagens"
    class="mt-4 flex max-h-96 flex-col gap-3 overflow-y-auto rounded-xl bg-surface-1 p-4"
  >
    {#each chat.events as event (event.id)}
      <li class="rounded-xl bg-white p-3" data-testid="chat-message">
        <p class="text-sm">
          <span class="font-bold text-navy-900">{authorName(event.authorId)}</span>
          <time class="ml-2 text-gray-600" datetime={event.createdAt}>
            {timeFormat.format(new Date(event.createdAt))}
          </time>
        </p>
        <!-- Always as text, never {@html}: this is what blocks XSS. -->
        <p class="mt-1 break-words whitespace-pre-wrap text-ink">{event.content}</p>
      </li>
    {/each}

    {#each chat.pending as item (item.ref)}
      <li class="rounded-xl bg-white p-3 opacity-70" data-testid="chat-pending">
        <p class="text-sm font-bold text-navy-900">Você</p>
        <p class="mt-1 break-words whitespace-pre-wrap text-ink">{item.content}</p>
        {#if item.status === 'failed'}
          <p class="mt-1 text-sm text-red-700">
            Não enviada.
            <button class="font-bold underline" type="button" onclick={() => chat.retry(item.ref)}>
              Tentar de novo
            </button>
          </p>
        {:else}
          <p class="mt-1 text-sm text-gray-600">Enviando…</p>
        {/if}
      </li>
    {/each}

    {#if chat.events.length === 0 && chat.pending.length === 0 && chat.status === 'live'}
      <li class="text-sm text-gray-600">Nenhuma mensagem ainda. Comece a conversa!</li>
    {/if}
  </ol>

  {#if chat.error}
    <Alert tone="danger" class="mt-4">{chat.error}</Alert>
  {/if}

  <form
    class="mt-4 flex flex-col gap-3"
    onsubmit={(event) => {
      event.preventDefault();
      send();
    }}
  >
    <TextArea
      label="Mensagem"
      rows={2}
      maxlength={MAX_CONTENT_CHARS}
      bind:value={draft}
      onkeydown={onKeydown}
      hint="Enter envia; Shift+Enter quebra a linha."
    />
    <div class="flex justify-end">
      <Button type="submit" disabled={chat.status !== 'live' || draft.trim() === ''}>Enviar</Button>
    </div>
  </form>
</section>
