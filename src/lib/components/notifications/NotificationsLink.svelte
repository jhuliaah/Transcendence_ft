<script lang="ts">
  import { resolve } from '$app/paths';
  import type { ClassValue } from 'svelte/elements';

  interface Props {
    unreadCount: number;
    current?: boolean;
    class?: ClassValue;
  }

  let { unreadCount, current = false, class: className }: Props = $props();

  const label = $derived(
    unreadCount > 0
      ? `Avisos: ${unreadCount} ${unreadCount === 1 ? 'não lido' : 'não lidos'}`
      : 'Avisos'
  );
</script>

<a
  href={resolve('/notificacoes')}
  aria-label={label}
  aria-current={current ? 'page' : undefined}
  class={['gap-1.5', className]}
>
  Avisos
  {#if unreadCount > 0}
    <span
      aria-hidden="true"
      class="rounded-full bg-gold-500 px-1.5 text-meta font-extrabold text-gold-900"
    >
      {unreadCount > 99 ? '99+' : unreadCount}
    </span>
  {/if}
</a>
