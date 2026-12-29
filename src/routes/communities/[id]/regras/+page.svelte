<script lang="ts">
  import { resolve } from '$app/paths';
  import RulesFields from '#lib/components/community/RulesFields.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import { rulesToFormValues } from '#lib/governance/rules-form.ts';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  // The form starts with the rules in force; after a refused submit, with what was typed.
  const values = $derived(form?.rules ?? rulesToFormValues(data.rules));
  const errors = $derived(form && 'errors' in form ? form.errors : undefined);
  const back = $derived(resolve('/communities/[id]', { id: data.community.id }));
</script>

<svelte:head>
  <title>Propor mudança nas regras | Arenium</title>
</svelte:head>

<main class="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-9">
  <div>
    <a
      href={resolve('/communities/[id]', { id: data.community.id })}
      class="text-label font-bold text-blue-800 hover:underline"
    >
      ← Voltar para {data.community.name}
    </a>
    <h1 class="mt-2 text-h1 font-extrabold text-navy-900">Propor mudança nas regras</h1>
    <p class="mt-2 text-slate-body">
      A mudança vira uma votação na conversa, decidida pelas regras de agora. Se for aprovada, as
      regras novas valem para as próximas votações.
    </p>
  </div>

  {#if data.hasOpenChange}
    <Alert tone="info">Já existe uma votação de regras aberta. Espere ela terminar.</Alert>
  {/if}
  {#if form && 'message' in form && form.message}
    <Alert tone="danger">{form.message}</Alert>
  {/if}

  <form method="POST" class="flex flex-col gap-5">
    <TextArea
      label="Por que mudar"
      name="reason"
      required
      maxlength={1000}
      value={form?.reason ?? ''}
      error={errors?.reason?.[0]}
    />
    <RulesFields {values} {errors} />
    <div class="flex flex-wrap justify-end gap-3">
      <Button variant="secondary" href={back}>Cancelar</Button>
      <Button type="submit" variant="accent" disabled={data.hasOpenChange}>Abrir votação</Button>
    </div>
  </form>
</main>
