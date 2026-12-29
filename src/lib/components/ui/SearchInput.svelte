<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';

  interface Props extends Omit<HTMLInputAttributes, 'value' | 'type'> {
    label: string;
    value?: string;
  }

  let {
    label,
    value = $bindable(''),
    placeholder = 'Buscar',
    class: className,
    ...rest
  }: Props = $props();
</script>

<div class={['relative h-11', className]}>
  <Icon
    name="search"
    size={18}
    class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-gray-500"
  />
  <input
    type="search"
    aria-label={label}
    {placeholder}
    bind:value
    class="block h-11 w-full rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 border-thin border-transparent bg-surface-1 pr-4 pl-11 text-body text-ink placeholder:text-gray-500 focus:border-line"
    {...rest}
  />
</div>
