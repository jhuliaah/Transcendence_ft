<script lang="ts">
  import ProgressBar from '#lib/components/ui/ProgressBar.svelte';
  import { turnoutLabel } from '#lib/voting/format.ts';
  import { votingProgress, type VotingCounts } from '#lib/voting/progress.ts';

  interface Props extends VotingCounts {
    open: boolean;
  }

  let { eligible, yes, no, requiredVotes, open }: Props = $props();

  const progress = $derived(votingProgress({ eligible, yes, no, requiredVotes }));

  const quorumText = $derived.by(() => {
    if (progress.quorumReached) return 'Quórum atingido';
    if (!open) return `Quórum não atingido (mínimo: ${requiredVotes})`;

    const missing = progress.missingForQuorum;
    return missing === 1 ? 'Falta 1 voto para o quórum' : `Faltam ${missing} votos para o quórum`;
  });
</script>

<div class="mt-3 space-y-3 text-[15px] text-slate-body" data-testid="voting-progress">
  <div class="space-y-1">
    <p data-testid="quorum-status">
      <strong>{quorumText}</strong>: {turnoutLabel(progress.votes, eligible)}
    </p>
    <ProgressBar value={progress.quorumPercent} label="Progresso do quórum" tone="navy" />
    {#if progress.quorumReached && open}
      <p class="text-label text-gray-600">
        O quórum não aprova a proposta: o resultado depende dos votos Sim e Não.
      </p>
    {/if}
  </div>

  {#if progress.votes === 0}
    <p class="text-label text-gray-600" data-testid="no-votes">
      {open ? 'Nenhum voto ainda.' : 'Ninguém votou.'}
    </p>
  {:else}
    <div class="space-y-1" data-testid="vote-distribution">
      <p>Sim: {yes} ({progress.yesPercent}%)</p>
      <ProgressBar value={progress.yesPercent} label="Votos Sim" tone="green" />
      <p>Não: {no} ({progress.noPercent}%)</p>
      <ProgressBar value={progress.noPercent} label="Votos Não" tone="red" />
    </div>
  {/if}
</div>
