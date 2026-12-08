<script lang="ts">
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import Icon from './Icon.svelte';

  type Option = { value: string; label: string };

  interface Props extends Omit<HTMLSelectAttributes, 'value'> {
    label: string;
    options: Option[];
    value?: string;
    placeholder?: string;
    error?: string;
  }

  let {
    label,
    options,
    value = $bindable(''),
    placeholder,
    error,
    id,
    class: className,
    ...rest
  }: Props = $props();

  const generatedId = $props.id();
  const selectId = $derived(id ?? generatedId);
</script>

<div class={['flex flex-col gap-1.5', className]}>
  <label for={selectId} class="text-label font-bold text-navy-800">{label}</label>
  <div class="relative">
    <select
      id={selectId}
      bind:value
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error ? `${selectId}-error` : undefined}
      class={[
        'h-12 w-full appearance-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 rounded-input border-thin bg-white pr-11 pl-4 text-body text-ink',
        'disabled:cursor-not-allowed disabled:opacity-60',
        error ? 'border-red-700' : 'border-line'
      ]}
      {...rest}
    >
      {#if placeholder}
        <option value="" disabled>{placeholder}</option>
      {/if}
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
    <Icon
      name="chevron-down"
      size={18}
      class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-gray-600"
    />
  </div>
  {#if error}
    <p id="{selectId}-error" class="text-meta font-bold text-red-700">{error}</p>
  {/if}
</div>
