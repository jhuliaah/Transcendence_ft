<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { IconName } from '#lib/design/icons.ts';
  import Icon from './Icon.svelte';

  type Tone = 'info' | 'success' | 'warning' | 'danger';

  interface Props {
    tone?: Tone;
    title?: string;
    children?: Snippet;
    action?: Snippet;
    class?: string;
  }

  let { tone = 'info', title, children, action, class: className }: Props = $props();

  const tones: Record<Tone, { box: string; icon: IconName }> = {
    info: { box: 'border-blue-200 bg-blue-50 text-blue-800', icon: 'info' },
    success: { box: 'border-green-200 bg-green-50 text-green-700', icon: 'check' },
    warning: { box: 'border-gold-300 bg-gold-50 text-gold-700', icon: 'alert' },
    danger: { box: 'border-red-200 bg-red-50 text-red-700', icon: 'alert' }
  };

  const role = $derived(tone === 'danger' ? 'alert' : 'status');
</script>

<div {role} class={['flex gap-3 rounded-sub border-thin p-3.5', tones[tone].box, className]}>
  <Icon name={tones[tone].icon} size={20} class="mt-px" />
  <div class="flex flex-1 flex-col gap-2">
    <div class="text-label">
      {#if title}<p class="font-extrabold">{title}</p>{/if}
      {#if children}<div class="font-semibold">{@render children()}</div>{/if}
    </div>
    {#if action}<div>{@render action()}</div>{/if}
  </div>
</div>
