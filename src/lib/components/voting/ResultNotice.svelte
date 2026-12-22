<script lang="ts">
  import type { ResultContent } from '#lib/governance/events.ts';

  interface Props {
    result: ResultContent | null;
    title: string | null;
  }

  let { result, title }: Props = $props();

  const verdict = $derived(
    result
      ? {
          APPROVED: 'foi aprovado',
          REJECTED: 'foi rejeitado',
          EXPIRED: 'expirou sem quórum'
        }[result.outcome]
      : 'foi encerrado'
  );
</script>

<li class="mt-3 flex justify-center">
  <p
    data-testid="vote-result"
    data-outcome={result?.outcome}
    class="rounded-item bg-white px-4 py-2 text-center text-label font-bold text-navy-900 shadow-sm"
  >
    A votação de “{title ?? 'projeto'}” {verdict}.
    {#if result}
      {result.yes} Sim, {result.no} Não, {result.eligible}
      {result.eligible === 1 ? 'membro podia votar' : 'membros podiam votar'}.
    {/if}
  </p>
</li>
