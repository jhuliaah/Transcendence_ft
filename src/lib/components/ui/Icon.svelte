<script lang="ts">
  import type { SVGAttributes } from 'svelte/elements';
  import { icons, type IconName } from '#lib/design/icons.ts';

  interface Props extends SVGAttributes<SVGSVGElement> {
    name: IconName;
    size?: number;
    label?: string;
  }

  let { name, size = 20, label, class: className, ...rest }: Props = $props();
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  width={size}
  height={size}
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  class={['shrink-0', className]}
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
  focusable="false"
  {...rest}
>
  {#if label}<title>{label}</title>{/if}
  {#each icons[name] as d, index (index)}
    <path {d} />
  {/each}
</svg>
