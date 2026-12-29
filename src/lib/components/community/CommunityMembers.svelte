<script lang="ts">
  import { resolve } from '$app/paths';
  import { invalidate } from '$app/navigation';
  import { LIVE_DATA } from '#lib/live-data.ts';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Badge, { type BadgeTone } from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Modal from '#lib/components/ui/Modal.svelte';
  import CommunityInvite from './CommunityInvite.svelte';

  export type CommunityMember = {
    id: string;
    name: string | null;
    avatarUrl: string | null;
    role: 'OWNER' | 'ADMIN' | 'MEMBER';
    removable: boolean;
  };

  interface Props {
    communityId: string;
    communityName: string;
    visibility: 'PUBLIC' | 'PRIVATE';
    canInvite: boolean;
    members: CommunityMember[];
  }

  let { communityId, communityName, visibility, canInvite, members }: Props = $props();

  const roles: Record<CommunityMember['role'], { label: string; tone: BadgeTone }> = {
    OWNER: { label: 'Proprietário', tone: 'warning' },
    ADMIN: { label: 'Administrador', tone: 'info' },
    MEMBER: { label: 'Membro', tone: 'neutral' }
  };

  let target = $state<CommunityMember | null>(null);
  let confirmOpen = $state(false);
  let removing = $state(false);
  let errorMessage = $state('');

  function askToRemove(member: CommunityMember) {
    target = member;
    errorMessage = '';
    confirmOpen = true;
  }

  async function removeMember() {
    if (!target || removing) return;

    removing = true;
    errorMessage = '';

    try {
      const response = await fetch(`/communities/${communityId}/members/${target.id}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        errorMessage =
          response.status === 403
            ? 'Você não tem permissão para remover esta pessoa.'
            : response.status === 404
              ? 'Esta pessoa já não é membro da comunidade.'
              : 'Não foi possível remover. Tente novamente.';
        return;
      }

      confirmOpen = false;
      await invalidate(LIVE_DATA);
    } catch {
      errorMessage = 'Erro de conexão. Tente novamente.';
    } finally {
      removing = false;
    }
  }
</script>

<section aria-labelledby="members-title" class="border-b border-line px-5 py-4">
  <div class="flex items-center justify-between gap-3">
    <h3 id="members-title" class="text-meta font-bold text-gray-500 uppercase">
      Membros ({members.length})
    </h3>
    {#if canInvite}
      <CommunityInvite {communityId} {communityName} />
    {/if}
  </div>

  <ul class="mt-2 flex flex-col">
    {#each members as member (member.id)}
      {@const displayName = member.name || 'Usuário'}
      <li class="flex items-center gap-3 py-2">
        <a
          href={resolve('/perfil/[id]', { id: member.id })}
          class="flex min-w-0 flex-1 items-center gap-3 rounded-item focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          <Avatar name={displayName} src={member.avatarUrl} size="2xs" />
          <span class="flex min-w-0 flex-col items-start gap-1">
            <span class="max-w-full truncate text-label font-bold text-ink">{displayName}</span>
            <Badge tone={roles[member.role].tone}>{roles[member.role].label}</Badge>
          </span>
        </a>
        {#if member.removable}
          <Button
            variant="ghost"
            size="xs"
            aria-label="Remover {displayName}"
            onclick={() => askToRemove(member)}
          >
            Remover
          </Button>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<Modal title="Remover {target?.name || 'esta pessoa'}?" bind:open={confirmOpen}>
  <p class="text-body text-ink">
    A pessoa deixa de ver o chat e as votações desta comunidade, sai das tarefas em que participa e
    recebe uma notificação.
    {visibility === 'PRIVATE'
      ? 'Ela só volta com um novo convite.'
      : 'Ela pode pedir para voltar, mas só entra se alguém que administra a comunidade aceitar.'}
  </p>
  {#if errorMessage}
    <p class="text-label font-bold text-red-700" role="alert">{errorMessage}</p>
  {/if}
  {#snippet footer()}
    <Button variant="secondary" onclick={() => (confirmOpen = false)}>Cancelar</Button>
    <Button variant="danger" loading={removing} onclick={removeMember}>Remover</Button>
  {/snippet}
</Modal>
