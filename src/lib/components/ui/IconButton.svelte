<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import type { IconName } from '#lib/design/icons.ts';
  import Icon from './Icon.svelte';

  type Variant = 'solid' | 'soft' | 'ghost';
  type Size = 'sm' | 'md' | 'lg';

  interface Props extends HTMLButtonAttributes {
    icon: IconName;
    label: string;
    variant?: Variant;
    size?: Size;
  }

  let {
    icon,
    label,
    variant = 'soft',
    size = 'md',
    type = 'button',
    class: className,
    ...rest
  }: Props = $props();

  const variants: Record<Variant, string> = {
    solid: 'bg-navy-900 text-white hover:bg-navy-800',
    soft: 'bg-surface-2 text-navy-900 hover:bg-line',
    ghost: 'bg-transparent text-navy-900 hover:bg-surface-1'
  };

  const sizes: Record<Size, { box: string; icon: number }> = {
    sm: { box: 'size-8', icon: 16 },
    md: { box: 'size-10', icon: 20 },
    lg: { box: 'size-12', icon: 22 }
  };
</script>

<button
  {type}
  aria-label={label}
  title={label}
  class={[
    'inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 transition-[color,background-color,border-color,box-shadow]',
    'disabled:cursor-not-allowed disabled:opacity-50',
    variants[variant],
    sizes[size].box,
    className
  ]}
  {...rest}
>
  <Icon name={icon} size={sizes[size].icon} />
</button>
