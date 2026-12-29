<script lang="ts">
  import type { PageProps } from './$types';
  import PublicCommunity from '#lib/components/community/PublicCommunity.svelte';
  import CommunityWorkspace from '#lib/components/chat/CommunityWorkspace.svelte';

  let { data, form }: PageProps = $props();

  const community = $derived(data.community);

  // Only the active owner manages the community (settings, removal); the server enforces it too.
  const isOwner = $derived(
    community.participation.status === 'MEMBER' && community.participation.role === 'OWNER'
  );
</script>

<svelte:head>
  <title>{community.name} | Arenium</title>
  <meta name="description" content={community.description ?? `Comunidade ${community.name}`} />
</svelte:head>

{#if data.chat}
  <!-- Active members: the community is a chat, laid out like WhatsApp Web. -->
  <main class="h-full">
    {#key community.id}
      <CommunityWorkspace
        {community}
        userId={data.chat.userId}
        memberNames={data.chat.memberNames}
        conversations={data.chat.conversations}
        myDrafts={data.myDrafts}
        proposals={data.proposals}
        rules={data.rules}
        members={data.chat.members}
        canConfigure={isOwner}
        canManageJoinRequests={data.canManageJoinRequests}
        requests={data.requests}
      />
    {/key}
  </main>
{:else}
  <PublicCommunity
    {community}
    openVote={data.openVote}
    isAuthenticated={data.isAuthenticated}
    message={form?.message}
  />
{/if}
