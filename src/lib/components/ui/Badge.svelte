<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'brand';

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    tone?: BadgeTone;
    children?: Snippet;
  }

  let { tone = 'neutral', children, class: className, ...rest }: Props = $props();

  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-surface-2 text-gray-600',
    info: 'bg-blue-50 text-blue-800',
    success: 'bg-green-50 text-green-700',
    warning: 'bg-gold-50 text-gold-700',
    danger: 'bg-red-50 text-red-700',
    brand: 'bg-navy-900 text-white'
  };
</script>

<span
  class={[
    'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-micro font-extrabold whitespace-nowrap',
    tones[tone],
    className
  ]}
  {...rest}
>
  {@render children?.()}
</span>
