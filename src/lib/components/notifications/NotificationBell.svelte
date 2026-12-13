<script lang="ts">
  import { resolve } from '$app/paths';
  import Icon from '../ui/Icon.svelte';

  interface Props {
    unreadCount: number;
  }

  let { unreadCount }: Props = $props();

  const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';
</script>

<a
  href={resolve('/notificacoes')}
  aria-label={unreadCount > 0 ? `Notificações: ${unreadCount} não lidas` : 'Notificações'}
  class="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-blue-200 transition hover:bg-navy-800 hover:text-white {focusRing}"
>
  <Icon name="bell" size={21} />

  {#if unreadCount > 0}
    <span
      aria-hidden="true"
      class="absolute top-0.5 right-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-extrabold text-white"
    >
      {unreadCount > 99 ? '99+' : unreadCount}
    </span>
  {/if}
</a>
