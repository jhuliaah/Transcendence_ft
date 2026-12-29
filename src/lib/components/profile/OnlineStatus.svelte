<script lang="ts">
  import { presence } from '#lib/presence/presence-store.svelte.ts';

  let { userId }: { userId: string } = $props();

  const online = $derived(presence.isOnline(userId));
</script>

<!-- The text says the status; the dot only repeats it, for people who see colour. -->
{#if presence.ready}
  <span class="inline-flex items-center gap-1.5 text-meta font-normal text-gray-600">
    <span aria-hidden="true" class={['size-2.5 rounded-full', online ? 'bg-green-500' : 'bg-field']}
    ></span>
    {online ? 'Online' : 'Offline'}
  </span>
{/if}
