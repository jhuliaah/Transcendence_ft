<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import { stableTone, TONE_CLASSES } from '#lib/tones.ts';

  type Size = 'sm' | 'md' | 'lg' | 'xl';

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    id: string;
    name: string;
    size?: Size;
  }

  let { id, name, size = 'md', class: className, ...rest }: Props = $props();

  const sizes: Record<Size, string> = {
    sm: 'h-[47px] w-[42px] text-label',
    md: 'h-14 w-[50px] text-[17px]',
    lg: 'h-[85px] w-[76px] text-title',
    xl: 'h-[130px] w-[116px] text-[40px]'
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

<!-- The shape of the logo. Decorative: the name is always written next to it. -->
<span
  class={[
    'seal inline-flex shrink-0 items-center justify-center font-extrabold select-none',
    sizes[size],
    TONE_CLASSES[stableTone(id)],
    className
  ]}
  aria-hidden="true"
  {...rest}
>
  {initials}
</span>

<style>
  .seal {
    clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  }
</style>
