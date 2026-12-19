<script lang="ts">
  import { resolve } from '$app/paths';
  import type { CommunityListItem } from '#lib/types/community.ts';
  import CommunitySeal from './CommunitySeal.svelte';

  interface Props {
    community: CommunityListItem;
  }

  let { community }: Props = $props();
</script>

<a
  href={resolve('/communities/[id]', { id: community.id })}
  class="flex h-full flex-col gap-3.5 rounded-card bg-white p-5.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
>
  <span class="flex items-center gap-3.5">
    <CommunitySeal id={community.id} name={community.name} />
    <span class="flex min-w-0 flex-col">
      <strong class="text-lg leading-snug font-extrabold break-words text-navy-900">
        {community.name}
      </strong>
      <span class="text-label text-gray-600">
        {community.memberCount === 1 ? '1 membro' : `${community.memberCount} membros`}
      </span>
    </span>
  </span>

  {#if community.description}
    <span class="line-clamp-3 text-body break-words text-slate-body">{community.description}</span>
  {/if}

  <span class="mt-auto font-extrabold text-blue-800 underline underline-offset-[3px]">
    Ver comunidade
  </span>
</a>
