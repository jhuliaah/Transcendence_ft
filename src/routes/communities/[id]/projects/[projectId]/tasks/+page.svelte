<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import TaskForm from '#lib/components/projects/TaskForm.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Card from '#lib/components/ui/Card.svelte';
  import ProgressBar from '#lib/components/ui/ProgressBar.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';

  let { data, form }: PageProps = $props();

  const remaining = $derived(100 - data.total);
  const complete = $derived(data.problems.length === 0);
  const full = $derived(data.tasks.length >= data.maxTasks);

  // A string, so the page data refreshed every few seconds (see live-data.ts) does not reset the
  // field while the saved value stays the same.
  const savedShare = $derived(
    form?.action === 'share' && form.shareValues
      ? form.shareValues.communityShare
      : String(data.communityShare)
  );
  let communityShare = $derived(savedShare);

  function fieldErrors(errors: unknown) {
    return errors && typeof errors === 'object'
      ? (errors as Partial<
          Record<
            'title' | 'description' | 'stack' | 'capacity' | 'percent' | 'communityShare',
            string[]
          >
        >)
      : undefined;
  }
</script>

<svelte:head>
  <title>Tarefas do projeto | Arenium</title>
</svelte:head>

<main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
  <div class="flex flex-col gap-2">
    <a
      href={resolve('/communities/[id]/projects/[projectId]/edit', {
        id: data.project.communityId,
        projectId: data.project.id
      })}
      class="text-label font-bold text-blue-800 hover:underline"
    >
      ← Voltar para o projeto
    </a>

    <p class="text-meta font-bold uppercase tracking-wide text-gold-800">
      Projeto · Rascunho · {data.project.title}
    </p>

    <h1 class="text-heading font-extrabold text-navy-900">Tarefas e percentuais</h1>

    <p class="text-body text-gray-600">
      Divida o trabalho em tarefas e distribua 100% entre elas e a comunidade. Os percentuais
      representam uma divisão abstrata de lucros futuros e pertencem à tarefa, não às pessoas.
    </p>
  </div>

  <Card>
    <div class="flex flex-col gap-3" data-testid="task-total">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-subheading font-bold text-navy-900">Distribuição</h2>
        <Badge tone={complete ? 'success' : 'warning'}>
          {data.total}% de 100%
        </Badge>
      </div>

      <ProgressBar
        value={data.total}
        label="Percentual distribuído (tarefas e comunidade)"
        tone={complete ? 'green' : 'gold'}
      />

      <p class="text-meta text-gray-600" role="status">
        {#if complete}
          A distribuição está completa. O projeto já pode ser submetido.
        {:else if remaining > 0}
          Faltam {remaining}% para distribuir.
        {:else if remaining < 0}
          A soma passou de 100% em {-remaining}%. Reduza o percentual de alguma tarefa.
        {:else}
          A soma está em 100%, mas ainda falta ajustar:
        {/if}
      </p>
      {#if !complete && remaining === 0}
        <ul class="list-disc pl-5 text-meta text-gray-600" data-testid="distribution-problems">
          {#each data.problems as problem (problem)}
            <li>{problem}</li>
          {/each}
        </ul>
      {/if}
    </div>
  </Card>

  <Card>
    <form method="POST" action="?/share" class="flex flex-col gap-4" data-testid="community-share">
      <div class="flex flex-col gap-1">
        <h2 class="text-subheading font-bold text-navy-900">Parte da comunidade</h2>
        <p class="text-body text-gray-600">
          Parcela do projeto que fica com a comunidade. {data.minCommunityShare > 0
            ? `As regras desta comunidade pedem no mínimo ${data.minCommunityShare}%`
            : 'Pode ser 0%'}. As tarefas e a comunidade precisam somar exatamente 100%.
        </p>
      </div>

      <TextField
        label="Percentual da comunidade (%)"
        name="communityShare"
        type="number"
        inputmode="numeric"
        min={0}
        max={100}
        step={1}
        bind:value={communityShare}
        required
        error={form?.action === 'share' && 'errors' in form
          ? fieldErrors(form.errors)?.communityShare?.[0]
          : undefined}
      />

      <div class="flex justify-end">
        <Button type="submit" variant="secondary">Salvar parte da comunidade</Button>
      </div>
    </form>
  </Card>

  {#if form?.success && form.action === 'share'}
    <Alert tone="success" title="Parte da comunidade salva">O percentual foi atualizado.</Alert>
  {:else if form?.success && form.action === 'add'}
    <Alert tone="success" title="Tarefa adicionada">A tarefa foi salva.</Alert>
  {:else if form?.success && form.action === 'update'}
    <Alert tone="success" title="Tarefa atualizada">As alterações foram salvas.</Alert>
  {:else if form?.success && form.action === 'remove'}
    <Alert tone="success" title="Tarefa removida">A tarefa foi removida.</Alert>
  {/if}

  <section class="flex flex-col gap-3" aria-labelledby="tasks-heading">
    <h2 id="tasks-heading" class="text-subheading font-bold text-navy-900">
      Tarefas ({data.tasks.length}/{data.maxTasks})
    </h2>

    {#if data.tasks.length === 0}
      <p class="text-body text-gray-600">Nenhuma tarefa ainda. Adicione a primeira abaixo.</p>
    {/if}

    <ul class="flex flex-col gap-3">
      {#each data.tasks as task (task.id)}
        <li>
          <Card>
            <div class="flex flex-col gap-3" data-testid="task-item">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex flex-col gap-1">
                  <h3 class="text-label font-bold text-navy-900">{task.title}</h3>
                  <p class="text-meta text-gray-600">Stack: {task.stack}</p>
                </div>
                <div class="flex flex-wrap gap-2">
                  <Badge tone="brand">{task.percent}%</Badge>
                  <Badge tone="neutral">até {task.capacity} participante(s)</Badge>
                </div>
              </div>

              <p class="text-body text-gray-600">{task.description}</p>

              <details class="rounded-input border-thin border-line p-3">
                <summary class="cursor-pointer text-label font-bold text-blue-800">
                  Editar tarefa
                </summary>

                <div class="mt-4 flex flex-col gap-4">
                  <TaskForm
                    action="?/update"
                    submitLabel="Salvar tarefa"
                    taskId={task.id}
                    initial={form?.action === 'update' && form.taskId === task.id
                      ? form.values
                      : {
                          title: task.title,
                          description: task.description,
                          stack: task.stack,
                          capacity: String(task.capacity),
                          percent: String(task.percent)
                        }}
                    errors={form?.action === 'update' && form.taskId === task.id
                      ? fieldErrors(form.errors)
                      : undefined}
                  />

                  <form method="POST" action="?/remove" class="flex justify-end">
                    <input type="hidden" name="taskId" value={task.id} />
                    <Button type="submit" variant="danger">Remover tarefa</Button>
                  </form>
                </div>
              </details>
            </div>
          </Card>
        </li>
      {/each}
    </ul>
  </section>

  <Card>
    <div class="flex flex-col gap-4">
      <h2 class="text-subheading font-bold text-navy-900">Adicionar tarefa</h2>

      {#if full}
        <Alert tone="warning" title="Limite de tarefas">
          Um projeto pode ter no máximo {data.maxTasks} tarefas.
        </Alert>
      {:else}
        <TaskForm
          action="?/add"
          submitLabel="Adicionar tarefa"
          initial={form?.action === 'add' && !form.success ? form.values : undefined}
          errors={form?.action === 'add' && !form.success ? fieldErrors(form.errors) : undefined}
        />
      {/if}
    </div>
  </Card>
</main>
