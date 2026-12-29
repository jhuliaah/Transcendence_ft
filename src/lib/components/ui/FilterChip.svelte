<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    pressed?: boolean;
    children?: Snippet;
  }

  let {
    pressed = $bindable(false),
    children,
    onclick,
    class: className,
    ...rest
  }: Props = $props();
</script>

<button
  type="button"
  aria-pressed={pressed}
  onclick={(event) => {
    pressed = !pressed;
    onclick?.(event);
  }}
  class={[
    'inline-flex h-9 items-center gap-1.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 border-thin px-3.5 text-label font-bold transition-[color,background-color,border-color,box-shadow]',
    pressed
      ? 'border-navy-900 bg-navy-900 text-white'
      : 'border-line bg-white text-ink hover:bg-surface-1',
    className
  ]}
  {...rest}
>
  {@render children?.()}
</button>
