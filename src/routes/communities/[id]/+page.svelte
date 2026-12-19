<script lang="ts">
  import { resolve } from '$app/paths';
  import ParticipationBadge from '#lib/components/ParticipationBadge.svelte';
  import type { PageProps } from './$types';
  import CommunityJoinRequests from '#lib/components/community/CommunityJoinRequests.svelte';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import CommunityWorkspace from '#lib/components/chat/CommunityWorkspace.svelte';

  let { data }: PageProps = $props();

  const community = $derived(data.community);

  // Only the active owner manages the community (settings, removal); the server enforces it too.
  const isOwner = $derived(
    community.participation.status === 'MEMBER' && community.participation.role === 'OWNER'
  );

  const createdAt = $derived(
    new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(community.createdAt)
  );
</script>

<svelte:head>
  <title>{community.name} | Arenium</title>
  <meta name="description" content={community.description ?? `Comunidade ${community.name}`} />
</svelte:head>

{#if data.chat}
  <!-- Active members: the community is a chat, laid out like WhatsApp Web. -->
  <main>
    {#key community.id}
      <CommunityWorkspace
        {community}
        userId={data.chat.userId}
        memberNames={data.chat.memberNames}
        conversations={data.chat.conversations}
        myDrafts={data.myDrafts}
        canConfigure={isOwner}
        canManageJoinRequests={data.canManageJoinRequests}
        requests={data.requests}
      />
    {/key}
  </main>
{:else}
  <main class="mx-auto w-full max-w-page px-5 py-9 md:px-6">
    <div>
      <a href={resolve('/communities')} class="text-sm font-bold text-blue-800 hover:underline">
        ← Todas as comunidades
      </a>

      <article class="mt-4 rounded-2xl border border-line bg-white p-6 md:p-8">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-4">
            <CommunitySeal id={community.id} name={community.name} size="lg" />
            <h1 class="text-h1 font-extrabold text-navy-900">{community.name}</h1>
          </div>
          <ParticipationBadge participation={community.participation} />
        </div>

        {#if community.description}
          <p class="mt-4 leading-relaxed text-ink">{community.description}</p>
        {:else}
          <p class="mt-4 text-gray-600">Esta comunidade ainda não tem descrição.</p>
        {/if}

        <dl class="mt-6 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          <div>
            <dt class="text-sm text-gray-600">Proprietário</dt>
            <dd class="font-bold text-ink">{community.ownerName ?? 'Não informado'}</dd>
          </div>
          <div>
            <dt class="text-sm text-gray-600">Membros</dt>
            <dd class="font-bold text-ink">{community.memberCount}</dd>
          </div>
          <div>
            <dt class="text-sm text-gray-600">Visibilidade</dt>
            <dd class="font-bold text-ink">
              {community.visibility === 'PUBLIC' ? 'Pública' : 'Privada'}
            </dd>
          </div>
          <div>
            <dt class="text-sm text-gray-600">Entrada</dt>
            <dd class="font-bold text-ink">
              {community.joinPolicy === 'OPEN' ? 'Aberta' : 'Com aprovação'}
            </dd>
          </div>
          <div>
            <dt class="text-sm text-gray-600">Criada em</dt>
            <dd class="font-bold text-ink">{createdAt}</dd>
          </div>
        </dl>

        {#if isOwner}
          <div class="mt-6">
            <Button
              variant="secondary"
              size="sm"
              href={resolve('/communities/[id]/settings', { id: community.id })}
            >
              Configurações
            </Button>
          </div>
        {/if}

        {#if data.isAuthenticated && community.participation.status === 'NONE'}
          <p class="mt-6 rounded-xl bg-surface-1 p-4 text-sm text-gray-600">
            Você não participa desta comunidade.
          </p>
        {/if}

        {#if !data.isAuthenticated}
          <p class="mt-6 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
            <a href={resolve('/login')} class="font-bold underline">Entre</a> para ver a sua participação
            nesta comunidade.
          </p>
        {/if}
      </article>
      {#if data.canManageJoinRequests}
        <section class="mt-6">
          <CommunityJoinRequests communityId={community.id} initialRequests={data.requests} />
        </section>
      {/if}
    </div>
  </main>
{/if}
