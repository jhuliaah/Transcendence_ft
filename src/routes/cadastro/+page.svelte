<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let hydrated = $state(false);

  onMount(() => {
    hydrated = true;
  });
</script>

<svelte:head>
  <title>Criar conta | Arenium</title>
  <meta name="description" content="Crie a sua conta gratuita no Arenium." />
</svelte:head>

<main class="mx-auto flex max-w-md flex-col gap-6 px-5 py-9">
  <h1 class="text-h1 font-extrabold text-navy-900">Criar conta</h1>

  {#if form?.success}
    <Alert tone="success">{form.message}</Alert>
    <Button variant="accent" href={resolve(`/login${data.next}`)} block>Entrar</Button>
  {:else}
    {#if form?.message}
      <Alert tone="danger">{form.message}</Alert>
    {/if}

    <form
      method="POST"
      class="flex flex-col gap-4"
      data-testid="registration-form"
      data-hydrated={hydrated ? 'true' : 'false'}
    >
      <TextField
        label="Nome (opcional)"
        name="name"
        autocomplete="name"
        maxlength={100}
        value={form?.values?.name ?? ''}
        error={form?.errors?.name?.[0]}
      />
      <TextField
        label="E-mail"
        name="email"
        type="email"
        autocomplete="email"
        required
        maxlength={254}
        value={form?.values?.email ?? ''}
        error={form?.errors?.email?.[0]}
      />
      <TextField
        label="Senha"
        name="password"
        type="password"
        autocomplete="new-password"
        minlength={8}
        maxlength={128}
        required
        hint="Use pelo menos 8 caracteres."
        error={form?.errors?.password?.[0]}
      />
      <Button type="submit" variant="accent" block>Criar conta</Button>
    </form>

    <p>
      Já tem conta?
      <a
        href={resolve(`/login${data.next}`)}
        class="font-bold text-blue-800 underline underline-offset-[3px]">Entrar</a
      >
    </p>
  {/if}
</main>
