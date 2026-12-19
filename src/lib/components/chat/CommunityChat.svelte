<script lang="ts">
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import type { ChatStore } from '#lib/chat/chat-store.svelte.ts';
  import { buildTimeline } from '#lib/chat/timeline.ts';
  import Alert from '#lib/components/ui/Alert.svelte';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
  import IconButton from '#lib/components/ui/IconButton.svelte';
  import ChatComposer from './ChatComposer.svelte';
  import MessageBubble from './MessageBubble.svelte';
  import Button from '#lib/components/ui/Button.svelte';

  interface Props {
    chat: ChatStore;
    community: { id: string; name: string; memberCount: number };
    userId: string;
    // userId -> display name of the active members.
    memberNames: Record<string, string>;
    canConfigure: boolean;
    infoOpen: boolean;
    onToggleInfo: () => void;
    myDrafts: {
      id: string;
      title: string;
      updatedAt: Date;
    }[];
  }

  let {
    chat,
    community,
    userId,
    memberNames,
    myDrafts,
    canConfigure,
    infoOpen,
    onToggleInfo
  }: Props = $props();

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
  <header class="flex items-center gap-3 border-b border-line bg-white px-3 py-2.5 md:px-4">
    <a
      href={resolve('/communities')}
      class="rounded-full p-1 text-navy-900 hover:bg-surface-1 md:hidden"
      aria-label="Voltar para as comunidades"
    >
      <Icon name="arrow-left" size={22} />
    </a>

    <CommunitySeal id={community.id} name={community.name} size="sm" />

    <div class="min-w-0 flex-1">
      <h1 id="chat-title" class="truncate text-subheading font-extrabold text-navy-900">
        {community.name}
      </h1>
      <p
        class={['truncate text-meta', chat.status === 'live' ? 'text-gray-600' : 'text-gold-700']}
        data-testid="chat-status"
        data-status={chat.status}
      >
        {subtitle}
      </p>
    </div>

    {#if canConfigure}
      <a
        href={resolve('/communities/[id]/settings', { id: community.id })}
        aria-label="Configurações"
        title="Configurações"
        class="flex size-10 items-center justify-center rounded-full text-navy-900 transition hover:bg-surface-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      >
        <Icon name="settings" size={20} />
      </a>
    {/if}

    <Button href={resolve('/communities/[id]/projects/new', { id: community.id })} size="sm">
      Novo projeto
    </Button>

    <IconButton
      icon="info"
      label="Dados da comunidade"
      variant="ghost"
      aria-expanded={infoOpen}
      aria-controls="community-info"
      onclick={onToggleInfo}
    />
  </header>

  <section
    aria-labelledby="my-projects-title"
    class="border-b border-line bg-white px-3 py-3 md:px-4"
    data-testid="my-projects"
  >
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 id="my-projects-title" class="text-label font-extrabold text-navy-900">Meus projetos</h2>

      <span class="text-meta text-gray-500">
        {myDrafts.length}
        {myDrafts.length === 1 ? 'rascunho' : 'rascunhos'}
      </span>
    </div>

    {#if myDrafts.length > 0}
      <ul class="flex gap-2 overflow-x-auto pb-1">
        {#each myDrafts as draft (draft.id)}
          <li class="min-w-0 shrink-0">
            <a
              href={resolve('/communities/[id]/projects/[projectId]/edit', {
                id: community.id,
                projectId: draft.id
              })}
              class="block max-w-64 rounded-xl border border-line bg-surface-1 px-3 py-2 transition hover:border-gold-500 hover:bg-gold-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              data-testid="my-project-draft"
            >
              <span class="block truncate text-label font-bold text-navy-900">
                {draft.title}
              </span>
              <span class="mt-1 block text-meta text-gray-600"> Rascunho · Editar </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-meta text-gray-600">
        Você ainda não criou projetos nesta comunidade. Use “Novo projeto” para começar.
      </p>
    {/if}
  </section>

  <ol
    bind:this={list}
    aria-label="Mensagens"
    aria-live="polite"
    class="flex-1 overflow-y-auto px-3 py-3 md:px-[6%]"
  >
    {#each timeline as item (item.key)}
      {#if item.type === 'day'}
        <li class="my-3 flex justify-center first:mt-1">
          <span
            class="rounded-item bg-white/90 px-3 py-1 text-meta font-bold text-gray-600 shadow-[0_1px_0.5px_rgb(0_26_50/0.13)]"
          >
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
    <div class="bg-surface-2 px-3 pt-2 md:px-4">
      <Alert tone="danger">{chat.error}</Alert>
    </div>
  {/if}

  <ChatComposer
    disabled={chat.status !== 'live'}
    onSend={(text) => chat.sendChatMessage(text).ok}
  />
</section>
