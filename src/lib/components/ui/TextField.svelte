<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLInputAttributes, 'value'> {
    label: string;
    value?: string;
    hint?: string;
    error?: string;
    surface?: 'white' | 'muted';
  }

  let {
    label,
    value = $bindable(''),
    hint,
    error,
    surface = 'white',
    id,
    class: className,
    ...rest
  }: Props = $props();

  const generatedId = $props.id();
  const inputId = $derived(id ?? generatedId);
  const describedBy = $derived(error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined);
</script>

<div class={['flex flex-col gap-1.5', className]}>
  <label for={inputId} class="text-label font-bold text-navy-800">{label}</label>
  <input
    id={inputId}
    bind:value
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={describedBy}
    class={[
      'block h-12 w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 rounded-input border-thin px-4 text-body text-ink transition-[color,background-color,border-color,box-shadow] placeholder:text-gray-500',
      'read-only:cursor-default read-only:bg-surface-2 read-only:text-gray-600',
      'disabled:cursor-not-allowed disabled:opacity-60',
      surface === 'white' ? 'bg-white' : 'bg-surface',
      error ? 'border-red-700' : 'border-line'
    ]}
    {...rest}
  />
  {#if error}
    <p id="{inputId}-error" class="text-meta font-bold text-red-700">{error}</p>
  {:else if hint}
    <p id="{inputId}-hint" class="text-meta text-gray-600">{hint}</p>
  {/if}
</div>
