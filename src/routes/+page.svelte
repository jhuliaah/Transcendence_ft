<script lang="ts">
  import Landing from '#lib/components/home/Landing.svelte';
  import MemberHome from '#lib/components/home/MemberHome.svelte';
  import PublicCommunities from '#lib/components/home/PublicCommunities.svelte';
  import SideLogo from '#lib/components/home/SideLogo.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Início | Arenium</title>
  <meta
    name="description"
    content="Um app gratuito em que a ideia vira projeto, o grupo vota e as pessoas assumem o trabalho."
  />
</svelte:head>

{#snippet communities(title: string)}
  <PublicCommunities
    {title}
    communities={data.communities}
    query={data.query}
    hasMore={data.hasMore}
  />
{/snippet}

<SideLogo />

{#if data.user}
  <MemberHome
    conversations={data.conversations}
    userId={data.user.id}
    pendingVote={data.pendingVote}
  >
    {@render communities('Conheça outras comunidades')}
  </MemberHome>
{:else}
  <Landing>
    {@render communities('Comunidades públicas')}
  </Landing>
{/if}
