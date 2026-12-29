<script lang="ts">
  import Select from '#lib/components/ui/Select.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import type { RulesFormValues } from '#lib/governance/rules-form.ts';

  interface Props {
    values: RulesFormValues;
    errors?: Record<string, string[] | undefined>;
  }

  let { values, errors }: Props = $props();
</script>

<fieldset class="flex flex-col gap-4 rounded-item border border-line p-4">
  <legend class="px-1 text-label font-extrabold text-navy-900">Regras das votações</legend>

  <TextField
    label="Quórum (%)"
    name="quorumPercent"
    type="number"
    inputmode="numeric"
    min="1"
    max="100"
    required
    value={values.quorumPercent}
    hint="Quantos dos membros que podem votar precisam votar."
    error={errors?.quorumPercent?.[0]}
  />
  <TextField
    label="Aprovação (%)"
    name="approvalPercent"
    type="number"
    inputmode="numeric"
    min="1"
    max="99"
    required
    value={values.approvalPercent}
    hint="A proposta passa com mais do que esta parte de votos Sim."
    error={errors?.approvalPercent?.[0]}
  />
  <TextField
    label="Duração da votação (dias)"
    name="votingDays"
    type="number"
    inputmode="numeric"
    min="1"
    max="30"
    required
    value={values.votingDays}
    error={errors?.votingDays?.[0]}
  />
  <TextField
    label="Mínimo para a comunidade (%)"
    name="minCommunityShare"
    type="number"
    inputmode="numeric"
    min="0"
    max="99"
    required
    value={values.minCommunityShare}
    hint="A menor parte de cada projeto que fica para a comunidade."
    error={errors?.minCommunityShare?.[0]}
  />
  <Select
    label="Quem pode votar"
    name="whoCanVote"
    options={[
      { value: 'ALL_MEMBERS', label: 'Todos os membros' },
      { value: 'ADMINS', label: 'Só quem administra' }
    ]}
    value={values.whoCanVote}
    error={errors?.whoCanVote?.[0]}
  />
  <TextField
    label="Tempo mínimo de membro para votar (dias)"
    name="minMemberDays"
    type="number"
    inputmode="numeric"
    min="0"
    max="365"
    required
    value={values.minMemberDays}
    hint="Com 0, a pessoa vota desde o primeiro dia. Quem administra vota sempre."
    error={errors?.minMemberDays?.[0]}
  />
  <TextArea
    label="Outras regras (opcional)"
    name="rulesText"
    maxlength={5000}
    value={values.text}
    error={errors?.text?.[0]}
  />
</fieldset>
