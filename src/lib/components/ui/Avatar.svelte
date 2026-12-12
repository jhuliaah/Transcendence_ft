<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';

  type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  type Tone = 'navy' | 'gold' | 'blue' | 'green' | 'red';

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    name: string;
    size?: Size;
    tone?: Tone;
  }

  let { name, size = 'md', tone = 'navy', class: className, ...rest }: Props = $props();

  const sizes: Record<Size, string> = {
    xs: 'size-[34px] text-label',
    sm: 'size-10 text-body',
    md: 'size-12 text-subheading',
    lg: 'size-[76px] text-title',
    xl: 'size-[84px] text-display'
  };

  const tones: Record<Tone, string> = {
    navy: 'bg-navy-900 text-gold-500',
    gold: 'bg-gold-500 text-navy-900',
    blue: 'bg-blue-500 text-white',
    green: 'bg-green-500 text-white',
    red: 'bg-red-700 text-white'
  };

  const initials = $derived(
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || '?'
  );
</script>

<span
  class={[
    'inline-flex shrink-0 items-center justify-center rounded-full font-extrabold select-none',
    sizes[size],
    tones[tone],
    className
  ]}
  aria-hidden="true"
  {...rest}
>
  {initials}
</span>
