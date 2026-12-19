<script lang="ts">
  import { resolve } from '$app/paths';
  import Button from '#lib/components/ui/Button.svelte';
</script>

<svelte:head>
  <title>Início | Arenium</title>
  <meta name="description" content="Plataforma de gestão de comunidades e projetos." />
</svelte:head>

<main class="mx-auto w-full max-w-page px-5 py-16 md:px-6">
  <h1 class="max-w-2xl text-h1 font-extrabold text-navy-900">
    Sua comunidade decide. A burocracia, a gente resolve.
  </h1>

  <p class="mt-4 max-w-xl text-lg text-slate-body">
    Um app gratuito em que a ideia vira projeto, o grupo vota e as pessoas assumem o trabalho.
  </p>

  <Button variant="accent" href={resolve('/communities')} class="mt-8">Explorar comunidades</Button>
</main>
