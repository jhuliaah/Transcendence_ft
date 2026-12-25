<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import ParticipationBadge from '#lib/components/ParticipationBadge.svelte';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import CommunitySearchForm from '#lib/components/community/CommunitySearchForm.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import { communitySearchQuery } from '#lib/schemas/community-search.ts';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  // Set by the settings page after the owner removes a community.
  const communityRemoved = $derived(page.url.searchParams.get('removida') === '1');

  const filtered = $derived(
    Boolean(data.search.q) || data.search.entry !== 'all' || data.search.mine !== 'all'
  );

  const pageHref = (number: number) =>
    `${resolve('/communities')}${communitySearchQuery(data.search, number)}` as ReturnType<
      typeof resolve
    >;

  function totalLabel(total: number) {
    return total === 1 ? '1 comunidade' : `${total} comunidades`;
  }

  function memberLabel(count: number) {
    return count === 1 ? '1 membro' : `${count} membros`;
  }
</script>

<svelte:head>
  <title>Comunidades | Arenium</title>
  <meta name="description" content="Encontre comunidades públicas no Arenium." />
</svelte:head>

<main class="mx-auto w-full max-w-page px-5 py-9 md:px-6">
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-h1 font-extrabold text-navy-900">Comunidades</h1>

      {#if data.isAuthenticated}
        <a
          href={resolve('/communities/new')}
          class="rounded-full bg-navy-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-navy-800"
        >
          Criar comunidade
        </a>
      {/if}
    </div>

    {#if communityRemoved}
      <Alert tone="success" class="mt-6">A comunidade foi removida.</Alert>
    {/if}

    <CommunitySearchForm search={data.search} isAuthenticated={data.isAuthenticated} />

    <p class="mt-6 text-label text-gray-600">{totalLabel(data.total)}</p>

    {#if data.communities.length === 0}
      <p class="mt-3 rounded-2xl border border-line bg-white p-6 text-gray-600">
        {filtered
          ? 'Nenhuma comunidade encontrada com esses filtros.'
          : 'Ainda não há comunidades públicas.'}
      </p>
    {:else}
      <ul class="mt-3 space-y-3" aria-label="Comunidades públicas">
        {#each data.communities as community (community.id)}
          <li>
            <a
              href={resolve('/communities/[id]', { id: community.id })}
              class="block rounded-2xl border border-line bg-white p-5 transition hover:border-blue-500"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-3.5">
                  <CommunitySeal id={community.id} name={community.name} />
                  <h2 class="text-lg font-extrabold text-navy-900">{community.name}</h2>
                </div>
                <ParticipationBadge participation={community.participation} />
              </div>

              {#if community.description}
                <p class="mt-2 text-ink">{community.description}</p>
              {/if}

              <p class="mt-3 text-sm text-gray-600">{memberLabel(community.memberCount)}</p>
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    {#if data.pageCount > 1}
      <nav aria-label="Paginação" class="mt-8 flex flex-wrap items-center justify-center gap-3">
        {#if data.page > 1}
          <Button variant="secondary" size="sm" href={pageHref(data.page - 1)}>Anterior</Button>
        {/if}
        <span class="text-label font-bold text-navy-900">
          Página {data.page} de {data.pageCount}
        </span>
        {#if data.page < data.pageCount}
          <Button variant="secondary" size="sm" href={pageHref(data.page + 1)}>Próxima</Button>
        {/if}
      </nav>
    {/if}
  </div>
</main>
