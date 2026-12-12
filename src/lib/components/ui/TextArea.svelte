<script lang="ts">
  import type { HTMLTextareaAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLTextareaAttributes, 'value'> {
    label: string;
    value?: string;
    hint?: string;
    error?: string;
  }

  let {
    label,
    value = $bindable(''),
    hint,
    error,
    rows = 4,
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
  <textarea
    id={inputId}
    {rows}
    bind:value
    aria-invalid={error ? 'true' : undefined}
    aria-describedby={describedBy}
    class={[
      'block w-full resize-y focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 rounded-input border-thin bg-white px-4 py-3 text-body text-ink transition-[color,background-color,border-color,box-shadow] placeholder:text-gray-500',
      'disabled:cursor-not-allowed disabled:opacity-60',
      error ? 'border-red-700' : 'border-line'
    ]}
    {...rest}></textarea>
  {#if error}
    <p id="{inputId}-error" class="text-meta font-bold text-red-700">{error}</p>
  {:else if hint}
    <p id="{inputId}-hint" class="text-meta text-gray-600">{hint}</p>
  {/if}
</div>
