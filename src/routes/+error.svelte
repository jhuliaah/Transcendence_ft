<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import Button from '#lib/components/ui/Button.svelte';

  const titles: Record<number, string> = {
    403: 'Acesso negado',
    404: 'Página não encontrada',
    409: 'Esta ação não está mais disponível',
    422: 'Esta ação não está disponível'
  };

  const defaultMessages = new Set([
    'Not Found',
    'Not found',
    'Internal Error',
    'You are not allowed to do this'
  ]);

  const title = $derived(titles[page.status] ?? 'Algo deu errado');
  const message = $derived(
    page.status < 500 && page.error?.message && !defaultMessages.has(page.error.message)
      ? page.error.message
      : page.status >= 500
        ? 'Tente novamente em alguns instantes.'
        : ''
  );
</script>

<svelte:head>
  <title>{title} | Arenium</title>
</svelte:head>

<main class="mx-auto flex w-full max-w-xl flex-col items-start gap-4 px-5 py-16">
  <p class="text-meta font-bold uppercase tracking-wide text-gold-800">Erro {page.status}</p>
  <h1 class="text-title font-extrabold text-navy-900">{title}</h1>
  {#if message}
    <p class="text-body text-slate-body">{message}</p>
  {/if}
  <Button href={resolve('/')}>Voltar para o início</Button>
</main>
