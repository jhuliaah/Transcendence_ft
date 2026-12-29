<script lang="ts">
  import { resolve } from '$app/paths';
  import { tick } from 'svelte';
  import type { ChatStore } from '#lib/chat/chat-store.svelte.ts';
  import { buildTimeline } from '#lib/chat/timeline.ts';
  import Alert from '#lib/components/ui/Alert.svelte';
  import ProposalCard from '#lib/components/voting/ProposalCard.svelte';
  import ResultNotice from '#lib/components/voting/ResultNotice.svelte';
  import { parseProposalContent } from '#lib/governance/events.ts';
  import type { ProposalView } from '#lib/voting/view.ts';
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
    proposals: ProposalView[];
    infoOpen: boolean;
    onToggleInfo: () => void;
    myDrafts: {
      id: string;
      title: string;
      updatedAt: Date;
    }[];
  }

  let { chat, community, userId, memberNames, myDrafts, proposals, infoOpen, onToggleInfo }: Props =
    $props();

  let list: HTMLOListElement | undefined = $state();
  let reply: { id: string; label: string } | null = $state(null);

  // Votings that are still open stay pinned above the messages. They come from the page data,
  // not from the history, which only holds the last messages.
  const openProposals = $derived(proposals.filter((view) => view.status === 'OPEN'));

  function startReply(id: string, label: string) {
    reply = { id, label };
  }

  function send(text: string): boolean {
    const sent = chat.sendChatMessage(text, reply?.id).ok;
    if (sent) reply = null;

    return sent;
  }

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

  function proposalOf(content: string) {
    try {
      return parseProposalContent(content);
    } catch {
      return null;
    }
  }

  // The title of a proposal, for the notice of its result.
  function titleOf(eventId: string | null): string | null {
    const content =
      chat.events.find((candidate) => candidate.id === eventId)?.content ??
      proposals.find((view) => view.eventId === eventId)?.content;

    return content ? (proposalOf(content)?.title ?? null) : null;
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

  {#if openProposals.length > 0}
    <section
      aria-label="Votações abertas"
      data-testid="open-votings"
      class="max-h-[45vh] shrink-0 space-y-3 overflow-y-auto border-b border-gold-200 bg-gold-50/60 px-4 py-3 md:px-7"
    >
      {#each openProposals as view (view.proposalId)}
        <div class="flex justify-center">
          <ProposalCard
            communityId={community.id}
            eventId={view.eventId}
            authorName={authorName(view.authorId)}
            proposal={proposalOf(view.content)}
            {view}
            {memberNames}
            now={new Date()}
            onReply={startReply}
          />
        </div>
      {/each}
    </section>
  {/if}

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
      {:else if item.type === 'proposal'}
        {@const view = proposals.find((candidate) => candidate.eventId === item.eventId) ?? null}
        <li class="mt-4 flex justify-center">
          {#if view?.status === 'OPEN'}
            <!-- The open voting is pinned above; this keeps its place in the conversation. -->
            <p
              data-testid="proposal-notice"
              class="rounded-item bg-white px-4 py-2 text-center text-label font-bold text-navy-900 shadow-sm"
            >
              {authorName(item.authorId)} enviou “{item.proposal?.title ?? 'um projeto'}” para
              votação. A votação está fixada no topo.
            </p>
          {:else}
            <ProposalCard
              communityId={community.id}
              eventId={item.eventId}
              authorName={authorName(item.authorId)}
              proposal={item.proposal}
              {view}
              {memberNames}
              now={new Date()}
              onReply={startReply}
            />
          {/if}
        </li>
      {:else if item.type === 'result'}
        <ResultNotice result={item.result} title={titleOf(item.proposalEventId)} />
      {:else}
        <MessageBubble
          message={item}
          authorName={authorName(item.authorId)}
          onRetry={(ref) => chat.retry(ref)}
          replyAuthorName={item.replyTo?.authorId ? authorName(item.replyTo.authorId) : null}
          onReply={startReply}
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
    onSend={send}
    replyLabel={reply?.label ?? null}
    onCancelReply={() => (reply = null)}
  />
</section>
