<script lang="ts">
  import { resolve } from '$app/paths';

  interface Props {
    communityId: string;
    drafts: { id: string; title: string }[];
  }

  let { communityId, drafts }: Props = $props();

  let menu: HTMLDetailsElement | undefined = $state();

  function close() {
    if (menu) menu.open = false;
  }
</script>

<svelte:window
  onclick={(event) => {
    if (!menu?.contains(event.target as Node)) close();
  }}
  onkeydown={(event) => {
    if (event.key !== 'Escape' || !menu?.open) return;
    close();
    menu.querySelector('summary')?.focus();
  }}
/>

<!-- A native disclosure: it opens without JavaScript too. -->
<details bind:this={menu} class="relative" data-testid="my-projects">
  <summary
    class="flex min-h-11 cursor-pointer list-none items-center rounded text-[15px] font-bold whitespace-nowrap text-blue-800 underline underline-offset-[3px] hover:text-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 [&::-webkit-details-marker]:hidden"
  >
    Rascunhos ({drafts.length})
  </summary>
  <ul
    class="absolute top-full z-20 max-h-72 w-64 overflow-y-auto rounded-sub border border-line bg-white py-1.5 shadow-lg max-md:left-0 md:right-0"
  >
    {#each drafts as draft (draft.id)}
      <li>
        <a
          href={resolve('/communities/[id]/projects/[projectId]/edit', {
            id: communityId,
            projectId: draft.id
          })}
          data-testid="my-project-draft"
          class="flex min-h-11 items-center px-4 font-bold text-navy-900 hover:bg-surface-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500"
        >
          <span class="truncate">{draft.title}</span>
        </a>
      </li>
    {/each}
  </ul>
</details>
