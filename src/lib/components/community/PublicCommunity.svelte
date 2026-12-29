<script lang="ts">
  import { enhance } from '$app/forms';
  import { resolve } from '$app/paths';
  import ArenaBackdrop from '#lib/components/home/ArenaBackdrop.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import OpenVoteCard from '#lib/components/voting/OpenVoteCard.svelte';
  import { returnQuery } from '#lib/return-path.ts';
  import type { VotePreview } from '#lib/voting/preview.ts';
  import type { CommunityDetails } from '#lib/types/community.ts';
  import CommunitySeal from './CommunitySeal.svelte';

  interface Props {
    community: CommunityDetails;
    openVote: VotePreview | null;
    isAuthenticated: boolean;
    message?: string;
  }

  let { community, openVote, isAuthenticated, message }: Props = $props();

  let sending = $state(false);

  const status = $derived(community.participation.status);
  const isOpen = $derived(community.joinPolicy === 'OPEN');
  // Who was removed needs an approval to come back, even when the entry is open.
  const joinsAtOnce = $derived(isOpen && status !== 'REMOVED');
  const next = $derived(returnQuery(`/communities/${community.id}`));
  const createdAt = $derived(
    new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(community.createdAt)
  );
</script>

{#snippet action(name: string, label: string, variant: 'accent' | 'secondary')}
  <form
    method="POST"
    action="?/{name}"
    use:enhance={() => {
      sending = true;
      return async ({ update }) => {
        await update();
        sending = false;
      };
    }}
  >
    <Button type="submit" {variant} disabled={sending}>{label}</Button>
  </form>
{/snippet}

<main>
  <div class="relative h-28 overflow-hidden bg-navy-800 md:h-[180px]">
    <ArenaBackdrop />
  </div>

  <div class="relative mx-auto -mt-16 flex w-full max-w-page flex-col gap-5 px-5 pb-14 md:px-6">
    <!-- The outline keeps a navy seal visible over the navy band. -->
    <span class="seal-outline -m-1.5 flex self-start bg-page p-1.5">
      <CommunitySeal id={community.id} name={community.name} size="xl" />
    </span>

    <div class="flex flex-wrap items-start gap-x-18 gap-y-9">
      <div class="flex min-w-0 flex-[1_1_460px] flex-col items-start gap-5 max-sm:basis-full">
        <h1 class="max-w-full text-h1 font-extrabold text-balance break-words text-navy-900">
          {community.name}
        </h1>
        {#if community.description}
          <p class="max-w-full text-lg leading-normal break-words text-slate-body">
            {community.description}
          </p>
        {/if}

        {#if message}
          <Alert tone="danger">{message}</Alert>
        {/if}

        {#if !isAuthenticated}
          <Button variant="accent" href={resolve(`/cadastro${next}`)}
            >Participar da comunidade</Button
          >
          <p class="text-slate-body">
            {isOpen
              ? 'A entrada é aberta. Você só precisa criar uma conta.'
              : 'Crie uma conta para pedir a entrada. Alguém que administra a comunidade aceita cada pedido.'}
            Já tem conta?
            <a
              href={resolve(`/login${next}`)}
              class="font-bold text-blue-800 underline underline-offset-[3px]">Entre</a
            >.
          </p>
        {:else if status === 'INVITED'}
          <p class="font-bold text-navy-900">Você recebeu um convite para participar.</p>
          <div class="flex flex-wrap gap-3">
            {@render action('acceptInvitation', 'Aceitar convite', 'accent')}
            {@render action('declineInvitation', 'Recusar convite', 'secondary')}
          </div>
        {:else if status === 'PENDING_REQUEST'}
          <div role="status">
            <p class="font-bold text-navy-900">Pedido enviado</p>
            <p class="text-slate-body">Alguém que administra a comunidade vai responder.</p>
          </div>
          {@render action('cancelRequest', 'Cancelar pedido', 'secondary')}
        {:else if status !== 'MEMBER'}
          {#if status === 'REJECTED'}
            <p class="font-bold text-navy-900">Seu último pedido foi recusado.</p>
          {:else if status === 'REMOVED'}
            <p class="font-bold text-navy-900">Você foi removido desta comunidade.</p>
          {/if}
          {@render action(
            'join',
            joinsAtOnce ? 'Participar da comunidade' : 'Pedir para participar',
            'accent'
          )}
          <p class="text-slate-body">
            {joinsAtOnce
              ? 'A entrada é aberta: você participa na hora.'
              : 'Alguém que administra a comunidade aceita cada pedido.'}
          </p>
        {/if}

        <p class="pt-1 text-slate-body">
          {community.memberCount === 1 ? '1 membro' : `${community.memberCount} membros`}.
          {#if community.ownerName}
            Criada por <strong class="text-navy-900">{community.ownerName}</strong> em {createdAt}.
          {:else}
            Criada em {createdAt}.
          {/if}
        </p>
      </div>
      {#if openVote}
        <div class="min-w-0 flex-[1_1_360px] max-sm:basis-full">
          <OpenVoteCard vote={openVote} />
        </div>
      {/if}
    </div>
  </div>
</main>

<style>
  .seal-outline {
    clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  }
</style>
