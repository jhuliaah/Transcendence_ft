<script lang="ts">
  import { enhance } from '$app/forms';
  import { resolve } from '$app/paths';
  import AvatarForm from '#lib/components/profile/AvatarForm.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>Editar perfil | Arenium</title>
  <meta name="description" content="Mude o nome e a foto que aparecem no Arenium." />
</svelte:head>

<main class="mx-auto flex max-w-md flex-col gap-6 px-5 py-9">
  <h1 class="text-h1 font-extrabold text-navy-900">Editar perfil</h1>

  <AvatarForm
    name={data.user.name || data.user.email}
    src={data.user.avatarUrl ?? null}
    error={form && 'avatarError' in form ? form.avatarError : undefined}
  />

  <form method="POST" action="?/save" class="flex flex-col gap-4" use:enhance>
    <TextField
      label="Nome"
      name="name"
      autocomplete="name"
      required
      maxlength={100}
      value={(form && 'name' in form ? form.name : data.user.name) ?? ''}
      error={form && 'error' in form ? form.error : undefined}
      hint="É assim que os outros membros veem você."
    />
    <TextField
      label="E-mail"
      type="email"
      value={data.user.email}
      readonly
      hint="O e-mail não pode ser mudado e só você o vê."
    />
    <div class="flex flex-wrap justify-end gap-3">
      <Button variant="secondary" href={resolve('/perfil')}>Cancelar</Button>
      <Button type="submit" variant="accent">Salvar</Button>
    </div>
  </form>
</main>
