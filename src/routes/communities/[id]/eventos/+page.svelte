<script lang="ts">
  import { resolve } from '$app/paths';
  import Badge, { type BadgeTone } from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  const tones: Record<string, BadgeTone> = {
    Mensagem: 'neutral',
    Regras: 'info',
    Proposta: 'warning',
    Voto: 'info',
    Resultado: 'success'
  };

  const pageHref = (number: number) =>
    `${resolve('/communities/[id]/eventos', { id: data.community.id })}${number > 1 ? `?page=${number}` : ''}` as ReturnType<
      typeof resolve
    >;

  const totalLabel = $derived(data.total === 1 ? '1 evento' : `${data.total} eventos`);
</script>

<svelte:head>
  <title>Eventos de {data.community.name} | Arenium</title>
</svelte:head>

<main class="mx-auto flex w-full max-w-page flex-col gap-6 px-5 py-9 md:px-6">
  <div>
    <a
      href={resolve('/communities/[id]', { id: data.community.id })}
      class="text-label font-bold text-blue-800 hover:underline"
    >
      ← Voltar para {data.community.name}
    </a>
    <div class="mt-2 flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-h1 font-extrabold text-navy-900">Eventos da comunidade</h1>
      <Button
        variant="secondary"
        size="sm"
        href={resolve('/communities/[id]/eventos/exportar', { id: data.community.id })}
        data-sveltekit-reload
      >
        Baixar JSON
      </Button>
    </div>
    <p class="mt-2 text-slate-body">
      Tudo o que aconteceu em {data.community.name}: mensagens, regras, propostas, votos e
      resultados, do mais recente ao mais antigo. O arquivo JSON traz todos os eventos.
    </p>
  </div>

  <p class="text-label text-gray-600">{totalLabel}</p>

  {#if data.events.length === 0}
    <p class="rounded-2xl border border-line bg-white p-6 text-gray-600">
      Ainda não há eventos nesta comunidade.
    </p>
  {:else}
    <ol class="flex flex-col gap-3" aria-label="Eventos">
      {#each data.events as event (event.id)}
        <li class="rounded-2xl border border-line bg-white p-4">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge tone={tones[event.kindLabel] ?? 'neutral'}>{event.kindLabel}</Badge>
            <span class="text-label font-bold text-navy-900">{event.authorName}</span>
            <time class="text-label text-gray-600" datetime={event.createdAt.toISOString()}>
              {dateFormat.format(event.createdAt)}
            </time>
            <span class="ml-auto text-meta text-gray-500">#{event.seq}</span>
          </div>
          <p class="mt-2 text-body break-words text-ink">{event.summary}</p>
        </li>
      {/each}
    </ol>
  {/if}

  {#if data.pageCount > 1}
    <nav aria-label="Paginação" class="flex flex-wrap items-center justify-center gap-3">
      {#if data.page > 1}
        <Button variant="secondary" size="sm" href={pageHref(data.page - 1)}>Anterior</Button>
      {/if}
      <span class="text-label font-bold text-navy-900">
        Página {data.page} de {data.pageCount}
      </span>
      {#if data.page < data.pageCount}
        <Button variant="secondary" size="sm" href={pageHref(data.page + 1)}>Próxima</Button>
      {/if}
    </nav>
  {/if}
</main>
