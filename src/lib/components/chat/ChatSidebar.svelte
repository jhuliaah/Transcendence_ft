<script lang="ts">
  import { resolve } from '$app/paths';
  import type { ChatConversation } from '#lib/chat/types.ts';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';

  interface Props {
    conversations: ChatConversation[];
    activeId: string;
    userId: string;
  }

  let { conversations, activeId, userId }: Props = $props();

  function preview(conversation: ChatConversation): string {
    const last = conversation.lastMessage;
    if (!last) return 'Nenhuma mensagem ainda';

    const author = last.authorId === userId ? 'Você' : (last.authorName ?? 'Membro');
    return `${author}: ${last.content}`;
  }
</script>

<aside class="flex h-full w-full flex-col border-r border-sand bg-white">
  <h2 id="my-communities-title" class="px-5 pt-5.5 pb-3 text-xl font-extrabold text-navy-900">
    Suas comunidades
  </h2>

  <nav aria-labelledby="my-communities-title" class="min-h-0 flex-1 overflow-y-auto">
    <ul>
      {#each conversations as conversation (conversation.id)}
        {@const active = conversation.id === activeId}
        <li>
          <a
            href={resolve('/communities/[id]', { id: conversation.id })}
            aria-current={active ? 'page' : undefined}
            class={[
              'flex items-center gap-3 px-5 py-3 transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500',
              active ? 'bg-blue-50' : 'hover:bg-surface-1'
            ]}
          >
            <CommunitySeal id={conversation.id} name={conversation.name} size="sm" />
            <span class="flex min-w-0 flex-1 flex-col">
              <span
                class={[
                  'truncate text-body text-navy-900',
                  active ? 'font-extrabold' : 'font-bold'
                ]}
              >
                {conversation.name}
              </span>
              <span class="truncate text-label text-gray-600">{preview(conversation)}</span>
            </span>
            {#if !active && conversation.unreadCount > 0}
              <span
                class="rounded-full bg-navy-900 px-2.5 py-0.5 text-meta font-extrabold whitespace-nowrap text-white"
              >
                {conversation.unreadCount === 1 ? '1 nova' : `${conversation.unreadCount} novas`}
              </span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  </nav>
</aside>
