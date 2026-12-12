<script lang="ts">
  import type { ResolvedPathname } from '$app/types';
  import type { Snippet } from 'svelte';
  import type { IconName } from '#lib/design/icons.ts';
  import Icon from './Icon.svelte';

  interface Props {
    label: string;
    href?: ResolvedPathname;
    icon?: IconName;
    trailing?: Snippet;
    onclick?: (event: MouseEvent) => void;
    class?: string;
  }

  let { label, href, icon, trailing, onclick, class: className }: Props = $props();

  const classes = $derived([
    'flex min-h-13 w-full items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 px-4 py-3 text-left text-body font-bold text-ink transition-[color,background-color,border-color,box-shadow] hover:bg-surface-1',
    className
  ]);
</script>

{#snippet content()}
  {#if icon}<Icon name={icon} size={20} class="text-navy-800" />{/if}
  <span class="flex-1">{label}</span>
  {#if trailing}
    {@render trailing()}
  {:else}
    <Icon name="chevron-right" size={18} class="text-gray-500" />
  {/if}
{/snippet}

<svelte:element
  this={href ? 'a' : 'button'}
  {href}
  type={href ? undefined : 'button'}
  role={href ? 'link' : 'button'}
  class={classes}
  {onclick}
>
  {@render content()}
</svelte:element>
