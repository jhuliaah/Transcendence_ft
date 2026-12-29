<script lang="ts">
  import { enhance } from '$app/forms';
  import { resolve } from '$app/paths';
  import Badge, { type BadgeTone } from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import VotingProgress from './VotingProgress.svelte';
  import { COMMENT_MAX_CHARS, type ProposalContent } from '#lib/governance/events.ts';
  import { closesInLabel, STATUS_LABELS } from '#lib/voting/format.ts';
  import type { ProposalView } from '#lib/voting/view.ts';
  import { describeRulesChange } from '#lib/voting/rules-change.ts';

  interface Props {
    communityId: string;
    eventId: string;
    authorName: string;
    // null when the stored content could not be read.
    proposal: ProposalContent | null;
    // null while the page data does not know this voting (a proposal older than the last 20).
    view: ProposalView | null;
    memberNames: Record<string, string>;
    now: Date;
    onReply?: (eventId: string, label: string) => void;
  }

  let { communityId, eventId, authorName, proposal, view, memberNames, now, onReply }: Props =
    $props();

  type Pick = 'yes' | 'no' | null;

  // Step one chooses, step two sends: a click alone never casts a vote that cannot be undone.
  let pick: Pick = $state(null);
  let objection: 'change' | 'veto' = $state('change');
  let comment = $state('');
  let sending = $state(false);
  let message: string | null = $state(null);

  const tones: Record<ProposalView['status'], BadgeTone> = {
    OPEN: 'warning',
    APPROVED: 'success',
    REJECTED: 'danger',
    EXPIRED: 'neutral'
  };

  const open = $derived(view?.status === 'OPEN');
  const canVote = $derived(open && view?.canVote === true && view.myVote === null);
  const formId = $derived(`vote-${eventId}`);
  const noReady = $derived(pick !== 'no' || comment.trim().length > 0);

  function nameOf(userId: string): string {
    return memberNames[userId] ?? 'Membro';
  }

  function objectionLabel(value: 'CHANGE' | 'VETO' | null): string {
    return value === 'VETO' ? 'Veto' : 'Pede mudança';
  }
</script>

<article
  aria-labelledby="proposal-title-{eventId}"
  data-testid="proposal-card"
  data-status={view?.status}
  class="w-full max-w-xl rounded-item border border-gold-200 bg-gold-50 p-4 shadow-sm md:p-5"
>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    <Badge tone={view ? tones[view.status] : 'neutral'} data-testid="proposal-status">
      {view ? STATUS_LABELS[view.status] : 'Votação'}
    </Badge>
    {#if view && open}
      <span class="text-label font-bold text-gold-800">{closesInLabel(view.closesAt, now)}</span>
    {/if}
  </div>

  <h2 id="proposal-title-{eventId}" class="mt-2 text-heading font-extrabold text-navy-900">
    {proposal?.title ?? 'Projeto em votação'}
  </h2>
  <p class="text-label text-gray-600">Proposto por {authorName}</p>
  {#if (proposal?.type === 'project' && view?.status === 'APPROVED') || onReply}
    <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
      {#if proposal?.type === 'project' && view?.status === 'APPROVED'}
        <!-- Approved: the tasks, the execution and who takes part live on the project page. -->
        <Button
          variant="secondary"
          size="sm"
          href={resolve('/communities/[id]/projects/[projectId]', {
            id: communityId,
            projectId: proposal.projectId
          })}
        >
          Abrir projeto
        </Button>
      {/if}
      {#if onReply}
        <button
          type="button"
          data-testid="reply-to-proposal"
          class="min-h-11 text-[15px] font-bold text-blue-800 underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          onclick={() => onReply(eventId, proposal?.title ?? 'Projeto em votação')}
        >
          Responder
        </button>
      {/if}
    </div>
  {/if}

  {#if proposal}
    <details class="mt-2">
      <summary
        class="min-h-11 cursor-pointer text-[15px] font-bold text-blue-800 underline underline-offset-[3px]"
      >
        {proposal.type === 'rules' ? 'Ler a mudança' : 'Ler o projeto'}
      </summary>
      <div class="mt-1 space-y-2 text-[15px] text-slate-body">
        <p class="break-words whitespace-pre-wrap">{proposal.description}</p>
        {#if proposal.type === 'rules'}
          <ul class="space-y-1" data-testid="rules-change">
            {#each describeRulesChange(proposal.rules, proposal.newRules) as line (line)}
              <li>{line}</li>
            {/each}
          </ul>
        {:else}
          <ul class="space-y-1">
            {#each proposal.tasks as task, index (index)}
              <li>
                <strong>{task.title}</strong>: {task.share}% · {task.capacity}
                {task.capacity === 1 ? 'vaga' : 'vagas'}
              </li>
            {/each}
            <li><strong>Comunidade</strong>: {proposal.communityShare}%</li>
          </ul>
        {/if}
      </div>
    </details>
  {/if}

  {#if view}
    <VotingProgress
      eligible={view.eligible}
      yes={view.yes}
      no={view.no}
      requiredVotes={view.requiredVotes}
      {open}
    />

    {#if view.myVote}
      <p class="mt-1 text-[15px] font-bold text-navy-900" data-testid="my-vote">
        Seu voto: {view.myVote.choice === 'YES' ? 'Sim' : 'Não'}. Ele não pode ser trocado.
      </p>
    {:else if open && !view.canVote}
      <p class="mt-1 text-[15px] text-gray-600">
        Você não estava na lista de quem podia votar quando a votação abriu.
      </p>
    {/if}

    {#if canVote}
      <form
        id={formId}
        method="POST"
        action={resolve('/communities/[id]', { id: communityId }) + '?/vote'}
        class="mt-3 space-y-3"
        use:enhance={() => {
          sending = true;
          message = null;

          return async ({ result, update }) => {
            sending = false;

            if (result.type === 'failure') {
              const vote = (result.data as { vote?: { message?: string } } | undefined)?.vote;
              message = vote?.message ?? 'Não foi possível registrar o voto.';
            } else if (result.type === 'error') {
              message = 'Não foi possível registrar o voto.';
            } else {
              pick = null;
              comment = '';
            }

            await update({ reset: false });
          };
        }}
      >
        <input type="hidden" name="proposalId" value={view.proposalId} />

        <fieldset class="flex flex-wrap gap-2.5">
          <legend class="sr-only">Seu voto</legend>
          <label
            class={[
              'inline-flex min-h-11.5 min-w-26 cursor-pointer items-center justify-center rounded-sub border-2 bg-white px-5.5 font-extrabold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-500',
              pick === 'yes'
                ? 'border-green-700 bg-green-50 text-green-700'
                : 'border-green-700 text-green-700'
            ]}
          >
            <input type="radio" name="choice" value="yes" bind:group={pick} class="sr-only" />
            Sim
          </label>
          <label
            class={[
              'inline-flex min-h-11.5 min-w-26 cursor-pointer items-center justify-center rounded-sub border-2 bg-white px-5.5 font-extrabold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-500',
              pick === 'no'
                ? 'border-red-800 bg-red-50 text-red-800'
                : 'border-red-800 text-red-800'
            ]}
          >
            <input type="radio" name="choice" value="no" bind:group={pick} class="sr-only" />
            Não
          </label>
        </fieldset>

        {#if pick === 'no'}
          <fieldset class="space-y-2">
            <legend class="text-label font-bold text-navy-900">O que você pede?</legend>
            <label class="flex min-h-11 items-center gap-2 text-[15px]">
              <input type="radio" name="objection" value="change" bind:group={objection} />
              Mudança: o projeto precisa de ajustes
            </label>
            <label class="flex min-h-11 items-center gap-2 text-[15px]">
              <input type="radio" name="objection" value="veto" bind:group={objection} />
              Veto: sou contra o projeto
            </label>
            <label class="block text-label font-bold text-navy-900" for="comment-{eventId}">
              Comentário (obrigatório, todos verão)
            </label>
            <textarea
              id="comment-{eventId}"
              name="comment"
              rows="3"
              required
              maxlength={COMMENT_MAX_CHARS}
              bind:value={comment}
              class="block w-full resize-y rounded-sub border-thin border-field bg-white px-3 py-2 text-body text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            ></textarea>
          </fieldset>
        {/if}

        {#if pick}
          <Button type="submit" variant="primary" loading={sending} disabled={sending || !noReady}>
            Enviar voto
          </Button>
        {/if}

        {#if message}
          <p role="alert" class="text-label font-bold text-red-700" data-testid="vote-error">
            {message}
          </p>
        {/if}
      </form>
    {/if}

    {#if view.votes.length > 0}
      <details class="mt-3">
        <summary
          class="min-h-11 cursor-pointer text-[15px] font-bold text-blue-800 underline underline-offset-[3px]"
        >
          Ver os votos
        </summary>
        <ul class="mt-1 space-y-1 text-[15px] text-slate-body" data-testid="vote-list">
          {#each view.votes as vote (vote.userId)}
            <li>
              <strong>{nameOf(vote.userId)}</strong>:
              {vote.choice === 'YES' ? 'Sim' : `Não (${objectionLabel(vote.objection)})`}
              {#if vote.comment}<span class="break-words whitespace-pre-wrap">
                  — {vote.comment}</span
                >{/if}
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  {/if}
</article>
