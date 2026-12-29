<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { resolve } from '$app/paths';
  import CommunityJoinRequests from '#lib/components/community/CommunityJoinRequests.svelte';
  import CommunityMembers, {
    type CommunityMember
  } from '#lib/components/community/CommunityMembers.svelte';
  import CommunityLeave from '#lib/components/community/CommunityLeave.svelte';
  import ParticipationBadge from '#lib/components/ParticipationBadge.svelte';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import RulesSummary from '#lib/components/community/RulesSummary.svelte';
  import type { Ruleset } from '#lib/governance/ruleset.ts';
  import Button from '#lib/components/ui/Button.svelte';
  import IconButton from '#lib/components/ui/IconButton.svelte';
  import type { CommunityDetails } from '#lib/types/community.ts';

  interface Props {
    community: CommunityDetails;
    canConfigure: boolean;
    canManageJoinRequests: boolean;
    requests: ComponentProps<typeof CommunityJoinRequests>['initialRequests'];
    // null for who cannot see the chat; the panel only opens inside it.
    rules: Ruleset | null;
    members: CommunityMember[];
    onClose: () => void;
  }

  let { community, canConfigure, canManageJoinRequests, requests, rules, members, onClose }: Props =
    $props();

  const createdAt = $derived(
    new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(community.createdAt)
  );
</script>

<aside
  id="community-info"
  aria-labelledby="community-info-title"
  class="flex h-full w-full flex-col overflow-y-auto border-l border-line bg-white"
>
  <header
    class="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-white px-3 py-2.5"
  >
    <IconButton icon="close" label="Fechar" variant="ghost" onclick={onClose} />
    <h2 id="community-info-title" class="text-subheading font-extrabold text-navy-900">
      Sobre a comunidade
    </h2>
  </header>

  <div class="flex flex-col items-center gap-2 border-b border-line px-6 py-6 text-center">
    <CommunitySeal id={community.id} name={community.name} size="lg" />
    <p class="mt-1 text-heading font-extrabold break-words text-navy-900">{community.name}</p>
    <p class="text-label text-gray-600">
      Comunidade · {community.memberCount === 1 ? '1 membro' : `${community.memberCount} membros`}
    </p>
    <ParticipationBadge participation={community.participation} />
    <div class="mt-2 flex flex-wrap justify-center gap-2">
      {#if canConfigure}
        <Button
          variant="secondary"
          size="sm"
          href={resolve('/communities/[id]/settings', { id: community.id })}
        >
          Configurações
        </Button>
      {/if}
      <Button
        variant="secondary"
        size="sm"
        href={resolve('/communities/[id]/eventos', { id: community.id })}
      >
        Eventos
      </Button>
    </div>
  </div>

  <div class="border-b border-line px-5 py-4">
    <p class="text-meta font-bold text-gray-500 uppercase">Descrição</p>
    {#if community.description}
      <p class="mt-1 text-body leading-relaxed whitespace-pre-wrap text-ink">
        {community.description}
      </p>
    {:else}
      <p class="mt-1 text-body text-gray-600">Esta comunidade ainda não tem descrição.</p>
    {/if}
  </div>

  <dl class="grid grid-cols-2 gap-4 border-b border-line px-5 py-4">
    <div>
      <dt class="text-meta text-gray-600">Proprietário</dt>
      <dd class="text-label font-bold text-ink">{community.ownerName ?? 'Não informado'}</dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Visibilidade</dt>
      <dd class="text-label font-bold text-ink">
        {community.visibility === 'PUBLIC' ? 'Pública' : 'Privada'}
      </dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Entrada</dt>
      <dd class="text-label font-bold text-ink">
        {community.joinPolicy === 'OPEN' ? 'Aberta' : 'Com aprovação'}
      </dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Criada em</dt>
      <dd class="text-label font-bold text-ink">{createdAt}</dd>
    </div>
  </dl>

  {#if rules}
    <RulesSummary communityId={community.id} {rules} />
  {/if}

  {#if canManageJoinRequests}
    <div class="border-b border-line px-4 py-4">
      <CommunityJoinRequests communityId={community.id} initialRequests={requests} />
    </div>
  {/if}

  <CommunityMembers
    communityId={community.id}
    communityName={community.name}
    visibility={community.visibility}
    canInvite={canManageJoinRequests}
    {members}
  />

  <CommunityLeave
    communityId={community.id}
    communityName={community.name}
    visibility={community.visibility}
    joinPolicy={community.joinPolicy}
  />
</aside>
