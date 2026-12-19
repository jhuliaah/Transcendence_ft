<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import { TONE_CLASSES, type Tone } from '#lib/tones.ts';

  type Size = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    name: string;
    size?: Size;
    // 'light' is for navy backgrounds.
    tone?: Tone | 'light';
    // Photo of the person; without it, the initial of the name is shown.
    src?: string | null;
  }

  let { name, size = 'md', tone = 'navy', src = null, class: className, ...rest }: Props = $props();

  const sizes: Record<Size, string> = {
    '2xs': 'size-[30px] text-label',
    xs: 'size-[34px] text-label',
    sm: 'size-10 text-body',
    md: 'size-12 text-subheading',
    lg: 'size-[76px] text-title',
    xl: 'size-24 text-h1'
  };

  const initial = $derived(name.trim().charAt(0).toUpperCase() || '?');
</script>

<span
  class={[
    'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-extrabold select-none',
    sizes[size],
    tone === 'light' ? 'bg-blue-200 text-navy-900' : TONE_CLASSES[tone],
    className
  ]}
  aria-hidden="true"
  {...rest}
>
  {#if src}
    <img {src} alt="" referrerpolicy="no-referrer" class="size-full object-cover" />
  {:else}
    {initial}
  {/if}
</span>
