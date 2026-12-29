<script lang="ts">
  import { resolve } from '$app/paths';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Select from '#lib/components/ui/Select.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import RulesFields from '#lib/components/community/RulesFields.svelte';
  import { rulesToFormValues } from '#lib/governance/rules-form.ts';
  import type { PageProps } from './$types';

  let { form }: PageProps = $props();

  // After a failed submit keep what the person typed.
  const current = $derived(
    form?.values ?? { name: '', description: '', visibility: 'PUBLIC', joinPolicy: 'OPEN' }
  );
  const rules = $derived(form?.rules ?? rulesToFormValues());
</script>

<svelte:head>
  <title>Criar comunidade | Arenium</title>
  <meta name="description" content="Crie uma comunidade no Arenium." />
</svelte:head>

<main class="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-9">
  <div>
    <h1 class="text-h1 font-extrabold text-navy-900">Criar comunidade</h1>
    <p class="mt-2 text-slate-body">Um espaço para o grupo conversar, decidir e fazer projetos.</p>
  </div>

  {#if form?.message}
    <Alert tone="danger">{form.message}</Alert>
  {/if}

  <form method="POST" class="flex flex-col gap-5">
    <TextField
      label="Nome da comunidade"
      name="name"
      required
      maxlength={100}
      value={current.name}
      error={form?.errors?.name?.[0]}
    />
    <TextArea
      label="Descrição"
      name="description"
      maxlength={2000}
      hint="Conte para que serve a comunidade."
      value={current.description ?? ''}
      error={form?.errors?.description?.[0]}
    />
    <div class="flex flex-col gap-1.5">
      <Select
        label="Quem pode ver"
        name="visibility"
        options={[
          { value: 'PUBLIC', label: 'Pública' },
          { value: 'PRIVATE', label: 'Privada' }
        ]}
        value={current.visibility}
        error={form?.errors?.visibility?.[0]}
      />
      <p class="text-meta text-gray-600">
        A pública aparece na lista de comunidades. A privada só é vista por quem participa ou foi
        convidado.
      </p>
    </div>
    <div class="flex flex-col gap-1.5">
      <Select
        label="Como participar"
        name="joinPolicy"
        options={[
          { value: 'OPEN', label: 'Entrada aberta' },
          { value: 'APPROVAL', label: 'Com aprovação' }
        ]}
        value={current.joinPolicy}
        error={form?.errors?.joinPolicy?.[0]}
      />
      <p class="text-meta text-gray-600">
        Na entrada aberta, qualquer pessoa participa na hora. Com aprovação, alguém que administra a
        comunidade aceita cada pedido.
      </p>
    </div>
    <RulesFields values={rules} errors={form?.errors} />
    <div class="flex flex-wrap justify-end gap-3">
      <Button variant="secondary" href={resolve('/')}>Cancelar</Button>
      <Button type="submit" variant="accent">Criar comunidade</Button>
    </div>
  </form>
</main>
