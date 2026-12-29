<script lang="ts">
  interface Props {
    label?: string;
    class?: string;
  }

  let { label, class: className }: Props = $props();
</script>

{#if label}
  <div class={['flex items-center gap-3 text-meta text-gray-500', className]} role="separator">
    <span class="h-px flex-1 bg-line" aria-hidden="true"></span>
    {label}
    <span class="h-px flex-1 bg-line" aria-hidden="true"></span>
  </div>
{:else}
  <hr class={['border-0 border-t border-line', className]} />
{/if}
