<script lang="ts">
  import { enhance } from '$app/forms';
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Badge, { type BadgeTone } from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Card from '#lib/components/ui/Card.svelte';

  let { data, form }: PageProps = $props();

  const project = $derived(data.project);
  const inExecution = $derived(project.status === 'EXECUTION');

  const STATUS: Record<typeof project.status, { label: string; tone: BadgeTone }> = {
    DRAFT: { label: 'Rascunho', tone: 'neutral' },
    VOTING: { label: 'Em votação', tone: 'warning' },
    APPROVED: { label: 'Aprovado', tone: 'success' },
    REJECTED: { label: 'Rejeitado', tone: 'danger' },
    EXPIRED: { label: 'Expirado, sem quórum', tone: 'neutral' },
    EXECUTION: { label: 'Em execução', tone: 'info' }
  };

  // "0 de 1 vaga ocupada", "1 de 3 vagas ocupadas".
  function places(taken: number, capacity: number) {
    return `${taken} de ${capacity} ${capacity === 1 ? 'vaga ocupada' : 'vagas ocupadas'}`;
  }
</script>

<svelte:head>
  <title>{project.title} | Arenium</title>
</svelte:head>

<main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
  <div class="flex flex-col gap-2">
    <a
      href={resolve('/communities/[id]', { id: project.communityId })}
      class="text-label font-bold text-blue-800 hover:underline"
    >
      ← Voltar para a comunidade
    </a>

    <div class="flex flex-wrap items-center gap-3">
      <Badge tone={STATUS[project.status].tone} data-testid="project-status">
        {STATUS[project.status].label}
      </Badge>
      <span class="text-label text-gray-600">Proposto por {project.authorName}</span>
    </div>

    <h1 class="text-heading font-extrabold break-words text-navy-900">{project.title}</h1>
    <p class="text-body break-words whitespace-pre-wrap text-slate-body">{project.description}</p>
    <p class="text-label text-gray-600">Parte da comunidade: {project.communityShare}%</p>
  </div>

  {#if form?.message && !form.taskId}
    <Alert tone="danger">{form.message}</Alert>
  {/if}

  {#if project.status === 'APPROVED'}
    <Card>
      <div class="flex flex-col gap-3">
        <h2 class="text-subheading font-bold text-navy-900">Execução</h2>
        {#if data.isAuthor}
          <p class="text-body text-gray-600">
            A comunidade aprovou o projeto. Quando começar a execução, os membros podem pedir para
            participar das tarefas.
          </p>
          <form method="POST" action="?/start" use:enhance>
            <Button type="submit" variant="accent">Começar execução</Button>
          </form>
        {:else}
          <p class="text-body text-gray-600">
            A comunidade aprovou o projeto. Quando {project.authorName} começar a execução, você pode
            pedir para participar das tarefas.
          </p>
        {/if}
      </div>
    </Card>
  {/if}

  <section aria-labelledby="tasks-title" class="flex flex-col gap-4">
    <h2 id="tasks-title" class="text-subheading font-bold text-navy-900">Tarefas</h2>

    {#each project.tasks as task (task.id)}
      {@const free = task.capacity - task.participants.length}
      <Card>
        <article aria-labelledby="task-{task.id}" class="flex flex-col gap-3" data-testid="task">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h3 id="task-{task.id}" class="text-body font-extrabold break-words text-navy-900">
              {task.title}
            </h3>
            <span class="text-label font-bold text-gold-800">{task.percent}%</span>
          </div>
          {#if task.description}
            <p class="text-body break-words whitespace-pre-wrap text-slate-body">
              {task.description}
            </p>
          {/if}
          {#if task.stack}
            <p class="text-label text-gray-600">Stack: {task.stack}</p>
          {/if}

          <p class="text-label font-bold text-navy-900" data-testid="task-places">
            {places(task.participants.length, task.capacity)}
          </p>

          {#if task.participants.length > 0}
            <div>
              <h4 class="text-meta font-bold text-gray-500 uppercase">Participantes</h4>
              <ul class="mt-1 flex flex-wrap gap-2" aria-label="Participantes de {task.title}">
                {#each task.participants as person (person.userId)}
                  <li class="rounded-full bg-blue-50 px-3 py-1 text-label text-navy-900">
                    {person.name}
                  </li>
                {/each}
              </ul>
            </div>
          {/if}

          {#if data.isAuthor && task.pending.length > 0}
            <div>
              <h4 class="text-meta font-bold text-gray-500 uppercase">Pedidos para participar</h4>
              <ul class="mt-1 flex flex-col gap-2">
                {#each task.pending as person (person.userId)}
                  <li class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-body text-navy-900">{person.name}</span>
                    <span class="flex gap-2">
                      <form method="POST" action="?/accept" use:enhance>
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="userId" value={person.userId} />
                        <Button type="submit" size="sm" aria-label="Aceitar {person.name}">
                          Aceitar
                        </Button>
                      </form>
                      <form method="POST" action="?/refuse" use:enhance>
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="userId" value={person.userId} />
                        <Button
                          type="submit"
                          size="sm"
                          variant="secondary"
                          aria-label="Recusar {person.name}"
                        >
                          Recusar
                        </Button>
                      </form>
                    </span>
                  </li>
                {/each}
              </ul>
            </div>
          {/if}

          {#if inExecution}
            <div class="flex flex-wrap items-center gap-3 border-t border-line pt-3">
              {#if task.myStatus === 'ACCEPTED'}
                <span class="text-label font-bold text-green-700">Você participa desta tarefa.</span
                >
              {:else if task.myStatus === 'PENDING'}
                <span class="text-label text-gray-600">
                  Seu pedido espera a resposta de {project.authorName}.
                </span>
              {:else if task.myStatus === 'REFUSED'}
                <span class="text-label text-gray-600">Seu último pedido foi recusado.</span>
              {/if}

              {#if task.myStatus === 'ACCEPTED' || task.myStatus === 'PENDING'}
                <form method="POST" action="?/leave" use:enhance>
                  <input type="hidden" name="taskId" value={task.id} />
                  <Button type="submit" size="sm" variant="secondary">
                    {task.myStatus === 'ACCEPTED' ? 'Sair da tarefa' : 'Cancelar pedido'}
                  </Button>
                </form>
              {:else if free > 0}
                <form method="POST" action="?/join" use:enhance>
                  <input type="hidden" name="taskId" value={task.id} />
                  <Button type="submit" size="sm">Participar</Button>
                </form>
              {:else}
                <span class="text-label text-gray-600">Sem vagas.</span>
              {/if}
            </div>
          {/if}

          {#if form?.message && form.taskId === task.id}
            <Alert tone="danger">{form.message}</Alert>
          {/if}
        </article>
      </Card>
    {/each}
  </section>
</main>
