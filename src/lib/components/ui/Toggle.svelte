<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends Omit<HTMLButtonAttributes, 'role' | 'onchange'> {
    label: string;
    checked?: boolean;
    description?: string;
    onchange?: (checked: boolean) => void;
  }

  let {
    label,
    checked = $bindable(false),
    description,
    onchange,
    class: className,
    ...rest
  }: Props = $props();

  const id = $props.id();
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;
</script>

<button
  type="button"
  role="switch"
  aria-checked={checked}
  aria-labelledby={labelId}
  aria-describedby={description ? descriptionId : undefined}
  onclick={() => {
    checked = !checked;
    onchange?.(checked);
  }}
  class={[
    'flex w-full items-center justify-between gap-4 rounded-item text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50',
    className
  ]}
  {...rest}
>
  <span class="flex flex-col">
    <span id={labelId} class="text-body font-bold text-ink">{label}</span>
    {#if description}
      <span id={descriptionId} class="text-meta text-gray-600">{description}</span>
    {/if}
  </span>
  <span
    aria-hidden="true"
    class={[
      'relative h-[26px] w-11 shrink-0 rounded-full transition-colors',
      checked ? 'bg-green-500' : 'bg-gray-400'
    ]}
  >
    <span
      class={[
        'absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow transition-transform',
        checked && 'translate-x-[18px]'
      ]}
    ></span>
  </span>
</button>
