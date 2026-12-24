<script lang="ts">
  import { enhance } from '$app/forms';
  import { resolve } from '$app/paths';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Select from '#lib/components/ui/Select.svelte';
  import { PROJECT_COLUMNS } from '#lib/data/import.ts';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  let sending = $state(false);

  const options = $derived(data.communities.map(({ id, name }) => ({ value: id, label: name })));
  const card = 'flex flex-col gap-4 rounded-card bg-white p-5';
  const link =
    'inline-flex min-h-11 items-center font-bold text-blue-800 underline underline-offset-[3px]';
  const exportPath = resolve('/perfil/dados/exportar');
  const exportAll = `${exportPath}?format=json` as typeof exportPath;
</script>

<svelte:head>
  <title>Seus dados | Arenium</title>
  <meta name="description" content="Exporte os seus dados e importe projetos." />
</svelte:head>

<main class="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 py-9">
  <header class="flex flex-col items-start gap-2">
    <a href={resolve('/perfil')} class={link}>← Voltar ao perfil</a>
    <h1 class="text-h1 font-extrabold text-navy-900">Seus dados</h1>
  </header>

  <section class={card} aria-labelledby="export-title">
    <h2 id="export-title" class="text-xl font-extrabold text-navy-900">Exportar</h2>
    <p class="text-slate-body">
      Só os seus dados: perfil, comunidades, mensagens e os projetos que você criou, com as tarefas.
    </p>
    <!-- Downloads, not pages: the browser must request the file from the server. -->
    <div data-sveltekit-reload class="flex flex-col items-start gap-3">
      <Button href={exportAll}>Baixar tudo em JSON</Button>
      <ul class="flex flex-wrap gap-x-5">
        <li><a class={link} href="{exportPath}?format=xml">Tudo em XML</a></li>
        <li><a class={link} href="{exportPath}?format=csv&data=projects">Projetos (CSV)</a></li>
        <li>
          <a class={link} href="{exportPath}?format=csv&data=communities">Comunidades (CSV)</a>
        </li>
        <li><a class={link} href="{exportPath}?format=csv&data=messages">Mensagens (CSV)</a></li>
        <li><a class={link} href="{exportPath}?format=csv&data=profile">Perfil (CSV)</a></li>
      </ul>
    </div>
  </section>

  <section class={card} aria-labelledby="import-title">
    <h2 id="import-title" class="text-xl font-extrabold text-navy-900">Importar projetos</h2>
    <p class="text-slate-body">
      Os projetos entram como rascunho, no seu nome. Se houver um erro em qualquer linha, nada é
      importado. Use um arquivo exportado daqui como modelo.
    </p>

    {#if form && 'imported' in form && form.imported}
      <Alert tone="success">
        Importação concluída: {form.imported.projects} projeto(s) e {form.imported.tasks}
        tarefa(s).
      </Alert>
      <a class={link} href={resolve('/communities/[id]', { id: form.imported.communityId })}>
        Ver a comunidade →
      </a>
    {/if}

    {#if form && 'errors' in form && form.errors}
      <Alert tone="danger">
        <ul>
          {#each form.errors as message (message)}
            <li>{message}</li>
          {/each}
        </ul>
      </Alert>
    {/if}

    {#if data.communities.length === 0}
      <p class="text-slate-body">Entre em uma comunidade para importar projetos.</p>
    {:else}
      <form
        method="POST"
        action="?/import"
        enctype="multipart/form-data"
        class="flex flex-col items-start gap-4"
        use:enhance={() => {
          sending = true;
          return async ({ update }) => {
            await update();
            sending = false;
          };
        }}
      >
        <Select
          label="Comunidade de destino"
          name="communityId"
          {options}
          value={options[0].value}
          class="w-full"
        />
        <div class="flex w-full flex-col gap-1.5">
          <label for="import-file" class="text-label font-bold text-navy-800">Arquivo</label>
          <input
            id="import-file"
            type="file"
            name="file"
            accept=".json,.csv,.xml"
            required
            aria-describedby="import-hint"
            class="w-full max-w-full rounded-item border-thin border-field bg-white p-1.5 text-label text-navy-900 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-blue-50 file:px-4 file:font-bold file:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          />
          <p id="import-hint" class="text-meta break-words text-gray-600">
            JSON, CSV ou XML, até 256 KB. Colunas do CSV: {PROJECT_COLUMNS.join(', ')}.
          </p>
        </div>
        <Button type="submit" disabled={sending}>Importar</Button>
      </form>
    {/if}
  </section>
</main>
