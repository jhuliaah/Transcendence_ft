<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { listTimeLabel } from '#lib/chat/timeline.ts';
  import type { ChatConversation } from '#lib/chat/types.ts';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import PendingVoteCard from '#lib/components/voting/PendingVoteCard.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import type { VotePreview } from '#lib/voting/preview.ts';

  interface Props {
    conversations: ChatConversation[];
    userId: string;
    // The voting that waits longest for the person's vote, or null when none waits.
    pendingVote: { vote: VotePreview; waiting: number } | null;
    // The public communities the person does not take part in.
    children: Snippet;
  }

  let { conversations, userId, pendingVote, children }: Props = $props();

  const now = new Date();

  function preview({ lastMessage }: ChatConversation): string {
    if (!lastMessage) return 'Nenhuma mensagem ainda';

    const author = lastMessage.authorId === userId ? 'Você' : (lastMessage.authorName ?? 'Membro');
    return `${author}: ${lastMessage.content}`;
  }
</script>

<main class="mx-auto flex w-full max-w-page flex-col gap-9 px-5 pt-9 pb-14 md:px-6">
  <h1 class="text-h1 font-extrabold text-navy-900">Início</h1>

  {#if pendingVote}
    <PendingVoteCard vote={pendingVote.vote} waiting={pendingVote.waiting} />
  {/if}

  <section aria-labelledby="my-communities-title" class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="my-communities-title" class="text-2xl font-extrabold text-navy-900">
        Suas comunidades
      </h2>
      <Button variant="secondary" size="sm" href={resolve('/communities/new')}>
        Criar comunidade
      </Button>
    </div>

    {#if conversations.length > 0}
      <ul class="divide-y divide-page overflow-hidden rounded-card bg-white">
        {#each conversations as conversation (conversation.id)}
          <li>
            <a
              href={resolve('/communities/[id]', { id: conversation.id })}
              class="flex items-center gap-4 px-4 py-4 transition hover:bg-surface-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 sm:px-5.5"
            >
              <CommunitySeal id={conversation.id} name={conversation.name} />
              <span class="flex min-w-0 flex-1 flex-col">
                <strong class="truncate text-lg font-extrabold text-navy-900">
                  {conversation.name}
                </strong>
                <span class="truncate text-slate-body">{preview(conversation)}</span>
              </span>
              <span class="flex shrink-0 flex-col items-end gap-1">
                {#if conversation.lastMessage}
                  <time
                    datetime={conversation.lastMessage.createdAt.toISOString()}
                    class="shrink-0 text-label text-gray-600"
                  >
                    {listTimeLabel(conversation.lastMessage.createdAt, now)}
                  </time>
                {/if}
                {#if conversation.unreadCount > 0}
                  <span
                    class="rounded-full bg-navy-900 px-2.5 py-0.5 text-meta font-extrabold whitespace-nowrap text-white"
                  >
                    {conversation.unreadCount === 1
                      ? '1 nova'
                      : `${conversation.unreadCount} novas`}
                  </span>
                {/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-slate-body">
        Você ainda não participa de nenhuma comunidade. Conheça uma abaixo ou crie a sua.
      </p>
    {/if}
  </section>

  {@render children()}
</main>
