<script lang="ts">
  import type { ResolvedPathname } from '$app/types';
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  type Variant = 'primary' | 'accent' | 'secondary' | 'success' | 'danger' | 'ghost';
  type Size = 'lg' | 'md' | 'sm' | 'xs';

  interface Props extends HTMLButtonAttributes {
    variant?: Variant;
    size?: Size;
    block?: boolean;
    loading?: boolean;
    href?: ResolvedPathname;
    icon?: Snippet;
    children?: Snippet;
  }

  let {
    variant = 'primary',
    size = 'md',
    block = false,
    loading = false,
    href,
    icon,
    children,
    disabled,
    type = 'button',
    class: className,
    ...rest
  }: Props = $props();

  const variants: Record<Variant, string> = {
    primary: 'bg-navy-900 text-white font-extrabold hover:bg-navy-800',
    accent: 'bg-gold-500 text-gold-900 font-extrabold hover:bg-gold-700 hover:text-white',
    secondary:
      'bg-transparent text-navy-900 font-extrabold border-thin border-navy-900 hover:bg-surface-1',
    success: 'bg-green-600 text-white font-extrabold hover:bg-green-700',
    danger: 'bg-white text-red-900 font-extrabold border-thin border-red-200 hover:bg-red-50',
    ghost:
      'bg-transparent text-blue-800 font-extrabold underline underline-offset-[3px] hover:text-navy-900'
  };

  const sizes: Record<Size, string> = {
    lg: 'h-[54px] px-6 text-body',
    md: 'h-12 px-5 text-body',
    sm: 'h-11 px-5 text-[15px]',
    xs: 'min-h-11 px-3.5 py-2 text-label'
  };

  const isDisabled = $derived(disabled || loading);

  const classes = $derived([
    'inline-flex items-center justify-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 transition-[color,background-color,border-color,box-shadow] select-none',
    'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
    variants[variant],
    sizes[size],
    block && 'w-full',
    className
  ]);
</script>

{#snippet content()}
  {#if loading}
    <span
      class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    ></span>
  {:else if icon}
    {@render icon()}
  {/if}
  {@render children?.()}
{/snippet}

<svelte:element
  this={href ? 'a' : 'button'}
  {href}
  type={href ? undefined : type}
  disabled={href ? undefined : isDisabled}
  aria-disabled={href && isDisabled ? 'true' : undefined}
  aria-busy={loading}
  class={classes}
  {...rest}
>
  {@render content()}
</svelte:element>
