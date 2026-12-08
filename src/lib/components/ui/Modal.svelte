<script lang="ts">
  import type { Snippet } from 'svelte';
  import IconButton from './IconButton.svelte';

  interface Props {
    title: string;
    open?: boolean;
    children?: Snippet;
    footer?: Snippet;
    onclose?: () => void;
  }

  let { title, open = $bindable(false), children, footer, onclose }: Props = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  const titleId = $props.id();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  function close() {
    open = false;
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby={titleId}
  onclose={() => {
    open = false;
    onclose?.();
  }}
  onclick={(event) => {
    if (event.target === dialog) close();
  }}
  class="m-0 mt-auto w-full max-w-none rounded-t-card bg-white p-0 text-ink shadow-sheet backdrop:bg-navy-900/45 md:m-auto md:max-w-lg md:rounded-card"
>
  <div class="flex flex-col gap-4 p-5">
    <div class="mx-auto h-1 w-10 rounded-full bg-line md:hidden" aria-hidden="true"></div>
    <div class="flex items-center justify-between gap-3">
      <h2 id={titleId} class="text-heading font-extrabold text-navy-900">{title}</h2>
      <IconButton icon="close" label="Fechar" size="sm" onclick={close} />
    </div>
    {@render children?.()}
    {#if footer}
      <div class="flex justify-end gap-2">{@render footer()}</div>
    {/if}
  </div>
</dialog>
