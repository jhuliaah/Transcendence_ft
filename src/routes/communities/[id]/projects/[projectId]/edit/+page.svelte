<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Card from '#lib/components/ui/Card.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';

  let { data, form }: PageProps = $props();

  let title = $state('');
  let description = $state('');

  $effect(() => {
    title = form?.values?.title ?? data.project.title;
    description = form?.values?.description ?? data.project.description;
  });

  function getDescriptionError(errors: unknown): string | undefined {
    if (!errors || typeof errors !== 'object' || !('description' in errors)) {
      return undefined;
    }

    const description = errors.description;

    return Array.isArray(description) && typeof description[0] === 'string'
      ? description[0]
      : undefined;
  }
</script>

<svelte:head>
  <title>Editar projeto | Arenium</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
  <div class="flex flex-col gap-2">
    <a
      href={resolve('/communities/[id]', { id: data.project.communityId })}
      class="text-label font-bold text-blue-600 hover:underline"
    >
      ← Voltar para a comunidade
    </a>

    <p class="text-meta font-bold uppercase tracking-wide text-gold-700">Projeto · Rascunho</p>

    <h1 class="text-heading font-extrabold text-navy-900">Editar projeto</h1>

    <p class="text-body text-gray-600">Atualize o título e a descrição do seu projeto.</p>
  </div>

  {#if form?.success}
    <Alert tone="success" title="Projeto atualizado">As alterações foram salvas.</Alert>
  {/if}

  {#if form && !form.success}
    <Alert tone="danger" title="Não foi possível atualizar o projeto">
      Verifique os campos e tente novamente.
    </Alert>
  {/if}

  <Card>
    <form method="POST" class="flex flex-col gap-5">
      <TextField
        label="Título"
        name="title"
        bind:value={title}
        maxlength={100}
        required
        hint="Máximo de 100 caracteres."
        error={form?.errors?.title?.[0]}
      />

      <TextArea
        label="Descrição"
        name="description"
        bind:value={description}
        maxlength={2000}
        required
        rows={7}
        hint="Máximo de 2.000 caracteres."
        error={getDescriptionError(form?.errors)}
      />

      <div class="flex justify-end">
        <Button type="submit">Salvar alterações</Button>
      </div>
    </form>
  </Card>

  <Card>
    <form
      method="POST"
      action={resolve('/communities/[id]/projects/[projectId]/submit', {
        id: data.project.communityId,
        projectId: data.project.id
      })}
      class="flex flex-col gap-4"
    >
      <div class="flex flex-col gap-1">
        <h2 class="text-subheading font-bold text-navy-900">Submeter à votação</h2>
        <p class="text-body text-gray-600">
          Depois de submeter, o projeto vai para votação e não poderá mais ser editado. Salve as
          alterações antes de continuar.
        </p>
      </div>

      <div class="flex justify-end">
        <Button type="submit" variant="secondary">Submeter à votação</Button>
      </div>
    </form>
  </Card>
</div>
