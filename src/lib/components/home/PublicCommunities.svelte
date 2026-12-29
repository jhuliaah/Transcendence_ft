<script lang="ts">
  import { resolve } from '$app/paths';
  import CommunityCard from '#lib/components/community/CommunityCard.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import type { CommunityListItem } from '#lib/types/community.ts';

  interface Props {
    title: string;
    communities: CommunityListItem[];
    query: string;
  }

  let { title, communities, query }: Props = $props();
</script>

<section aria-labelledby="public-communities-title" class="flex flex-col gap-4.5">
  <div class="flex flex-wrap items-center justify-between gap-x-8 gap-y-3.5">
    <h2 id="public-communities-title" class="text-2xl font-extrabold text-navy-900">{title}</h2>

    <!-- A GET form: the search works without JavaScript and the address can be shared. -->
    <form
      role="search"
      action={resolve('/')}
      class="flex w-full max-w-[380px]"
      data-sveltekit-noscroll
      data-sveltekit-keepfocus
    >
      <label for="q" class="sr-only">Pesquisar comunidades públicas</label>
      <input
        id="q"
        name="q"
        type="search"
        maxlength="100"
        value={query}
        placeholder="Nome da comunidade"
        class="h-[46px] min-w-0 flex-1 rounded-l-xl border-thin border-r-0 border-field bg-white px-4 text-body placeholder:text-gray-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      />
      <button
        type="submit"
        class="h-[46px] rounded-r-xl bg-navy-900 px-4.5 text-body font-extrabold text-white hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      >
        Pesquisar
      </button>
    </form>
  </div>

  <div class="flex flex-wrap items-center gap-3">
    <Button variant="secondary" size="sm" href={resolve('/communities')}>
      Explorar todas as comunidades
    </Button>
    <span class="text-label text-gray-600">Filtre por entrada, participação e ordem.</span>
  </div>

  {#if communities.length > 0}
    <ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {#each communities as community (community.id)}
        <li><CommunityCard {community} /></li>
      {/each}
    </ul>
  {:else}
    <p role="status" class="text-body text-slate-body">
      {query
        ? 'Nenhuma comunidade encontrada com esse nome.'
        : 'Ainda não há comunidades públicas para mostrar.'}
    </p>
  {/if}
</section>
