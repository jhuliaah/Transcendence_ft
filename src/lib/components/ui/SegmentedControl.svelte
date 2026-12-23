<script lang="ts">
  type Option = { value: string; label: string };

  interface Props {
    label: string;
    options: Option[];
    value?: string;
    class?: string;
    onchange?: (value: string) => void;
  }

  let { label, options, value = $bindable(''), class: className, onchange }: Props = $props();

  const buttons: HTMLButtonElement[] = $state([]);

  function select(next: string) {
    value = next;
    onchange?.(next);
  }

  function onkeydown(event: KeyboardEvent, index: number) {
    const keys: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1
    };
    let target: number | undefined;

    if (event.key in keys) target = (index + keys[event.key] + options.length) % options.length;
    if (event.key === 'Home') target = 0;
    if (event.key === 'End') target = options.length - 1;
    if (target === undefined) return;

    event.preventDefault();
    select(options[target].value);
    buttons[target]?.focus();
  }
</script>

<div
  role="radiogroup"
  aria-label={label}
  class={['flex gap-1 rounded-full bg-surface-2 p-1', className]}
>
  {#each options as option, index (option.value)}
    {@const checked = option.value === value}
    <button
      bind:this={buttons[index]}
      type="button"
      role="radio"
      aria-checked={checked}
      tabindex={checked || (!value && index === 0) ? 0 : -1}
      onclick={() => select(option.value)}
      onkeydown={(event) => onkeydown(event, index)}
      class={[
        'h-10 flex-1 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 px-4 text-label font-extrabold transition-[color,background-color,border-color,box-shadow]',
        checked ? 'bg-white text-navy-900 shadow-sm' : 'text-gray-600 hover:text-navy-900'
      ]}
    >
      {option.label}
    </button>
  {/each}
</div>
