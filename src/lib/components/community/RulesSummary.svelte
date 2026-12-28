<script lang="ts">
  import { resolve } from '$app/paths';
  import Button from '#lib/components/ui/Button.svelte';
  import type { Ruleset } from '#lib/governance/ruleset.ts';

  interface Props {
    communityId: string;
    rules: Ruleset;
  }

  let { communityId, rules }: Props = $props();

  const days = (count: number) => (count === 1 ? '1 dia' : `${count} dias`);
</script>

<section aria-labelledby="community-rules-title" class="border-b border-line px-5 py-4">
  <h3 id="community-rules-title" class="text-meta font-bold text-gray-500 uppercase">
    Regras das votações
  </h3>
  <dl class="mt-2 flex flex-col gap-2 text-body text-ink">
    <div>
      <dt class="text-meta text-gray-600">Quem vota</dt>
      <dd class="font-bold">
        {rules.whoCanVote === 'ADMINS' ? 'Só quem administra' : 'Todos os membros'}
        {#if rules.minMemberDays > 0}
          , depois de {days(rules.minMemberDays)} na comunidade
        {/if}
      </dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Quórum</dt>
      <dd class="font-bold">{rules.quorumPercent}% de quem pode votar</dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Aprovação</dt>
      <dd class="font-bold">Mais de {rules.approvalPercent}% de votos Sim</dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Duração</dt>
      <dd class="font-bold">{days(rules.votingDays)}</dd>
    </div>
    <div>
      <dt class="text-meta text-gray-600">Mínimo para a comunidade em cada projeto</dt>
      <dd class="font-bold">{rules.minCommunityShare}%</dd>
    </div>
  </dl>
  {#if rules.text}
    <p class="mt-3 text-body leading-relaxed whitespace-pre-wrap break-words text-ink">
      {rules.text}
    </p>
  {/if}
  <Button
    variant="secondary"
    size="sm"
    class="mt-3"
    href={resolve('/communities/[id]/regras', { id: communityId })}
  >
    Propor mudança
  </Button>
</section>
