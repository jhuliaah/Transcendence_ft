<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Card from '#lib/components/ui/Card.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';

  let { data, form }: PageProps = $props();

  // Page data is replaced every few seconds (see live-data.ts), even when the project did not
  // change. Going through strings keeps what is being typed until the saved values really change.
  const savedTitle = $derived(form?.values?.title ?? data.project.title);
  const savedDescription = $derived(form?.values?.description ?? data.project.description);

  let title = $derived(savedTitle);
  let description = $derived(savedDescription);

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

<main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
  <div class="flex flex-col gap-2">
    <a
      href={resolve('/communities/[id]', { id: data.project.communityId })}
      class="text-label font-bold text-blue-800 hover:underline"
    >
      ← Voltar para a comunidade
    </a>

    <p class="text-meta font-bold uppercase tracking-wide text-gold-800">Projeto · Rascunho</p>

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
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-subheading font-bold text-navy-900">Tarefas e percentuais</h2>
        <Badge tone={data.taskTotal === 100 ? 'success' : 'warning'}>
          {data.taskCount} tarefa(s) · {data.taskTotal}% de 100%
        </Badge>
      </div>

      <p class="text-body text-gray-600">
        Divida o trabalho em tarefas e defina a parte da comunidade. Tudo precisa somar exatamente
        100% para o projeto poder ser submetido.
      </p>

      <div class="flex justify-end">
        <a
          href={resolve('/communities/[id]/projects/[projectId]/tasks', {
            id: data.project.communityId,
            projectId: data.project.id
          })}
          class="text-label font-bold text-blue-800 hover:underline"
        >
          Gerenciar tarefas e percentuais →
        </a>
      </div>
    </div>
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

      {#if data.submissionProblems.length > 0}
        <div
          class="flex flex-col gap-1 rounded-sub border-thin border-gold-300 bg-gold-50 p-3.5 text-gold-700"
          data-testid="submission-problems"
        >
          <p class="text-label font-bold">O projeto ainda não pode ser submetido</p>
          <ul class="list-disc pl-5 text-meta">
            {#each data.submissionProblems as problem (problem)}
              <li>{problem}</li>
            {/each}
          </ul>
        </div>
      {/if}

      <div class="flex justify-end">
        <Button type="submit" variant="secondary" disabled={data.submissionProblems.length > 0}>
          Submeter à votação
        </Button>
      </div>
    </form>
  </Card>
</main>
