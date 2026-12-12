<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { IconName } from '#lib/design/icons.ts';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    description?: string;
    icon?: IconName;
    action?: Snippet;
    class?: string;
  }

  let { title, description, icon, action, class: className }: Props = $props();
</script>

<div class={['flex flex-col items-center gap-2 px-4 py-6 text-center', className]}>
  {#if icon}
    <span
      class="mb-1 flex size-12 items-center justify-center rounded-full bg-surface-2 text-gray-600"
    >
      <Icon name={icon} size={22} />
    </span>
  {/if}
  <p class="text-body font-bold text-gray-600">{title}</p>
  {#if description}
    <p class="text-meta text-gray-500">{description}</p>
  {/if}
  {#if action}
    <div class="mt-2">{@render action()}</div>
  {/if}
</div>
