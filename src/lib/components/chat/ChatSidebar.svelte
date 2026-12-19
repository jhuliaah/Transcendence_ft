<script lang="ts">
  import { resolve } from '$app/paths';
  import { listTimeLabel } from '#lib/chat/timeline.ts';
  import type { ChatConversation } from '#lib/chat/types.ts';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
  import SearchInput from '#lib/components/ui/SearchInput.svelte';

  interface Props {
    conversations: ChatConversation[];
    activeId: string;
    userId: string;
  }

  let { conversations, activeId, userId }: Props = $props();

  let query = $state('');

  const now = new Date();

  const filtered = $derived(
    conversations.filter((conversation) =>
      conversation.name.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'))
    )
  );

  function preview(conversation: ChatConversation): string {
    const last = conversation.lastMessage;
    if (!last) return 'Nenhuma mensagem ainda';

    const author = last.authorId === userId ? 'Você' : (last.authorName ?? 'Membro');
    return `${author}: ${last.content}`;
  }
</script>

<aside class="flex h-full w-full flex-col border-r border-line bg-white">
  <header class="flex items-center justify-between gap-2 px-5 pt-3 pb-2">
    <h2 class="text-heading font-extrabold text-navy-900">Conversas</h2>
    <a
      href={resolve('/communities/new')}
      aria-label="Nova comunidade"
      title="Nova comunidade"
      class="flex size-10 items-center justify-center rounded-full text-navy-900 transition hover:bg-surface-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
    >
      <Icon name="plus" size={22} />
    </a>
  </header>

  <div class="px-5 pb-2">
    <SearchInput label="Buscar conversa" placeholder="Buscar conversa" bind:value={query} />
  </div>

  <nav aria-label="Conversas" class="flex-1 overflow-y-auto">
    <ul>
      {#each filtered as conversation (conversation.id)}
        {@const active = conversation.id === activeId}
        <li>
          <a
            href={resolve('/communities/[id]', { id: conversation.id })}
            aria-current={active ? 'page' : undefined}
            class={[
              'flex items-center gap-3 px-5 transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500',
              active ? 'bg-surface-2' : 'hover:bg-surface-1'
            ]}
          >
            <CommunitySeal id={conversation.id} name={conversation.name} size="sm" />
            <div class="min-w-0 flex-1 border-b border-line py-3">
              <div class="flex items-baseline justify-between gap-2">
                <span class="truncate text-body font-bold text-ink">{conversation.name}</span>
                {#if conversation.lastMessage}
                  <span class="shrink-0 text-meta text-gray-500">
                    {listTimeLabel(conversation.lastMessage.createdAt, now)}
                  </span>
                {/if}
              </div>
              <div class="flex items-center justify-between gap-2">
                <p class="truncate text-label text-gray-600">{preview(conversation)}</p>
                {#if !active && conversation.unreadCount > 0}
                  <span
                    class="rounded-full bg-navy-900 px-2.5 py-0.5 text-meta font-extrabold whitespace-nowrap text-white"
                  >
                    {conversation.unreadCount === 1
                      ? '1 nova'
                      : `${conversation.unreadCount} novas`}
                  </span>
                {/if}
              </div>
            </div>
          </a>
        </li>
      {:else}
        <li class="px-4 py-6 text-center text-label text-gray-600">
          {query ? 'Nenhuma conversa com esse nome.' : 'Você ainda não participa de comunidades.'}
        </li>
      {/each}
    </ul>
  </nav>

  <footer class="border-t border-line px-5 py-3">
    <a
      href={resolve('/communities')}
      class="inline-flex items-center gap-1.5 text-label font-bold text-blue-800 underline underline-offset-[3px] hover:text-navy-900"
    >
      <Icon name="globe" size={16} />
      Explorar comunidades
    </a>
  </footer>
</aside>
