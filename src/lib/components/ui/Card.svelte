<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  interface Props extends HTMLAttributes<HTMLElement> {
    as?: 'div' | 'section' | 'article' | 'li';
    padding?: 'none' | 'sm' | 'md';
    header?: Snippet;
    footer?: Snippet;
    children?: Snippet;
  }

  let {
    as = 'div',
    padding = 'md',
    header,
    footer,
    children,
    class: className,
    ...rest
  }: Props = $props();

  const paddings = { none: '', sm: 'p-3', md: 'p-4' } as const;
</script>

<svelte:element
  this={as}
  class={[
    'flex flex-col gap-3 rounded-card border-thin border-line bg-white',
    paddings[padding],
    className
  ]}
  {...rest}
>
  {#if header}
    <div class="flex items-center justify-between gap-3">{@render header()}</div>
  {/if}
  {@render children?.()}
  {#if footer}
    <div class="flex items-center justify-end gap-2">{@render footer()}</div>
  {/if}
</svelte:element>
