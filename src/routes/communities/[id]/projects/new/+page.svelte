<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Card from '#lib/components/ui/Card.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import { projectSchema } from '../../../../../lib/schemas/project';

  let { data, form }: PageProps = $props();

  let step = $state(1);
  let title = $state('');
  let description = $state('');

  $effect(() => {
    title = form?.values?.title ?? '';
    description = form?.values?.description ?? '';
  });

  let clientErrors = $state<{
    title?: string[];
    description?: string[];
  }>({});

  function continueToReview() {
    const result = projectSchema.safeParse({ title, description });

    if (!result.success) {
      clientErrors = result.error.flatten().fieldErrors;
      return;
    }

    title = result.data.title;
    description = result.data.description;
    clientErrors = {};
    step = 2;
  }

  function backToForm() {
    step = 1;
  }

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
  <title>Novo projeto | {data.community.name} | Arenium</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
  <div class="flex flex-col gap-2">
    <a
      href={resolve('/communities/[id]', { id: data.community.id })}
      class="text-label font-bold text-blue-600 hover:underline"
    >
      ← Voltar para {data.community.name}
    </a>

    <p class="text-meta font-bold uppercase tracking-wide text-gold-700">
      Novo projeto · Etapa {step} de 2
    </p>

    <h1 class="text-heading font-extrabold text-navy-900">
      {step === 1 ? 'Defina seu projeto' : 'Revise seu projeto'}
    </h1>

    <p class="text-body text-gray-600">
      {step === 1
        ? 'Informe o título e a descrição. Você poderá revisar tudo antes de criar.'
        : 'Confira os dados antes de salvar o projeto como rascunho.'}
    </p>
  </div>

  <div class="flex gap-2" aria-label="Progresso do formulário">
    <div class="h-1.5 flex-1 rounded-full bg-gold-500"></div>
    <div class="h-1.5 flex-1 rounded-full {step === 2 ? 'bg-gold-500' : 'bg-surface-2'}"></div>
  </div>

  {#if form && !form.success}
    <Alert tone="danger" title="Não foi possível criar o projeto">
      Verifique os campos e tente novamente.
    </Alert>
  {/if}

  <Card>
    {#if step === 1}
      <div class="flex flex-col gap-5">
        <TextField
          label="Título"
          bind:value={title}
          maxlength={100}
          required
          placeholder="Ex.: Plataforma de colaboração comunitária"
          hint="Máximo de 100 caracteres."
          error={clientErrors.title?.[0] ?? form?.errors?.title?.[0]}
        />

        <TextArea
          label="Descrição"
          bind:value={description}
          maxlength={2000}
          required
          rows={7}
          placeholder="Explique o objetivo e a ideia principal do projeto."
          hint="Máximo de 2.000 caracteres."
          error={clientErrors.description?.[0] ?? getDescriptionError(form?.errors)}
        />

        <div class="flex justify-end">
          <Button onclick={continueToReview}>Revisar projeto →</Button>
        </div>
      </div>
    {:else}
      <div class="flex flex-col gap-5">
        <div class="flex flex-col gap-2">
          <p class="text-meta font-bold uppercase tracking-wide text-gray-500">Título</p>
          <h2 class="text-subheading font-extrabold text-navy-900">{title}</h2>
        </div>

        <div class="flex flex-col gap-2">
          <p class="text-meta font-bold uppercase tracking-wide text-gray-500">Descrição</p>
          <p class="whitespace-pre-wrap text-body text-ink">{description}</p>
        </div>

        <Alert tone="info" title="O projeto será salvo como rascunho">
          Somente você poderá editar este projeto enquanto ele estiver em rascunho.
        </Alert>

        <form method="POST" class="flex flex-col gap-4">
          <input type="hidden" name="title" value={title} />
          <input type="hidden" name="description" value={description} />

          <div class="flex flex-col-reverse justify-between gap-3 sm:flex-row">
            <Button type="button" variant="secondary" onclick={backToForm}>
              ← Voltar e editar
            </Button>

            <Button type="submit" loading={false}>Confirmar e criar rascunho</Button>
          </div>
        </form>
      </div>
    {/if}
  </Card>
</div>
