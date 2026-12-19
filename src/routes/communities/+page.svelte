<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import ParticipationBadge from '#lib/components/ParticipationBadge.svelte';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  // Set by the settings page after the owner removes a community.
  const communityRemoved = $derived(page.url.searchParams.get('removida') === '1');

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

    {#if data.communities.length === 0}
      <p class="mt-8 rounded-2xl border border-line bg-white p-6 text-gray-600">
        Ainda não há comunidades públicas.
      </p>
    {:else}
      <ul class="mt-8 space-y-3" aria-label="Comunidades públicas">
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
  </div>
</main>
