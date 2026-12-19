<script lang="ts">
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import type { ChatStore } from '#lib/chat/chat-store.svelte.ts';
  import { buildTimeline } from '#lib/chat/timeline.ts';
  import Alert from '#lib/components/ui/Alert.svelte';
  import VoteBar from '#lib/components/voting/VoteBar.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
  import ChatComposer from './ChatComposer.svelte';
  import DraftsMenu from './DraftsMenu.svelte';
  import MessageBubble from './MessageBubble.svelte';
  import Button from '#lib/components/ui/Button.svelte';

  interface Props {
    chat: ChatStore;
    community: { id: string; name: string; memberCount: number };
    userId: string;
    // userId -> display name of the active members.
    memberNames: Record<string, string>;
    infoOpen: boolean;
    onToggleInfo: () => void;
    myDrafts: {
      id: string;
      title: string;
      updatedAt: Date;
    }[];
  }

  let { chat, community, userId, memberNames, myDrafts, infoOpen, onToggleInfo }: Props = $props();

  let list: HTMLOListElement | undefined = $state();

  const timeline = $derived(buildTimeline(chat.events, chat.pending, userId, new Date()));

  const subtitle = $derived(
    chat.status === 'live'
      ? community.memberCount === 1
        ? '1 membro'
        : `${community.memberCount} membros`
      : {
          idle: 'Desconectado',
          connecting: 'Conectando…',
          loading_history: 'Carregando mensagens…',
          offline: 'Sem conexão'
        }[chat.status]
  );

  function authorName(authorId: string): string {
    // Unknown: left the community, or joined after this page loaded.
    return memberNames[authorId] ?? 'Membro';
  }

  // Keep the newest message in view, like any chat.
  $effect(() => {
    void timeline.length;
    tick().then(() => {
      if (list) list.scrollTop = list.scrollHeight;
    });
  });
</script>

<section aria-labelledby="chat-title" class="flex h-full min-w-0 flex-1 flex-col bg-page">
  <header
    class="flex shrink-0 flex-wrap items-center justify-between gap-x-5 border-b border-sand bg-white px-4 py-2 md:px-7 md:py-3"
  >
    <div class="flex min-w-0 items-center gap-2 max-md:w-full">
      <a
        href={resolve('/')}
        class="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-navy-900 hover:bg-surface-1 md:hidden"
        aria-label="Voltar para as comunidades"
      >
        <Icon name="arrow-left" size={22} />
      </a>
      <div class="min-w-0">
        <h1 id="chat-title" class="truncate text-2xl font-extrabold text-navy-900">
          {community.name}
        </h1>
        <p
          class={[
            'truncate text-label',
            chat.status === 'live' ? 'text-gray-600' : 'text-gold-700'
          ]}
          data-testid="chat-status"
          data-status={chat.status}
        >
          {subtitle}
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-4 md:gap-x-5.5">
      <button
        type="button"
        aria-expanded={infoOpen}
        aria-controls="community-info"
        onclick={onToggleInfo}
        class="min-h-11 rounded text-[15px] font-bold text-blue-800 underline underline-offset-[3px] hover:text-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      >
        Sobre <span class="max-sm:sr-only">a comunidade</span>
      </button>
      {#if myDrafts.length > 0}
        <DraftsMenu communityId={community.id} drafts={myDrafts} />
      {/if}
      <Button
        variant="secondary"
        size="sm"
        href={resolve('/communities/[id]/projects/new', { id: community.id })}
      >
        Novo projeto
      </Button>
    </div>
  </header>

  <VoteBar />

  <ol
    bind:this={list}
    aria-label="Mensagens"
    aria-live="polite"
    class="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-7 md:py-6"
  >
    {#each timeline as item (item.key)}
      {#if item.type === 'day'}
        <li class="my-3 flex justify-center first:mt-1">
          <span class="text-label font-bold text-gray-600">
            {item.label}
          </span>
        </li>
      {:else}
        <MessageBubble
          message={item}
          authorName={authorName(item.authorId)}
          onRetry={(ref) => chat.retry(ref)}
        />
      {/if}
    {/each}

    {#if timeline.length === 0 && chat.status === 'live'}
      <li class="mt-6 flex justify-center">
        <span
          class="rounded-item bg-gold-50 px-4 py-2 text-center text-label text-gold-900 shadow-sm"
        >
          Nenhuma mensagem ainda. Comece a conversa!
        </span>
      </li>
    {/if}
  </ol>

  {#if chat.error}
    <div class="bg-white px-4 pt-2 md:px-7">
      <Alert tone="danger">{chat.error}</Alert>
    </div>
  {/if}

  <ChatComposer
    disabled={chat.status !== 'live'}
    onSend={(text) => chat.sendChatMessage(text).ok}
  />
</section>
