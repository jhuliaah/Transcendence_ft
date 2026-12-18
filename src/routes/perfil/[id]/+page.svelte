<script lang="ts">
  import { enhance, type SubmitFunction } from '$app/forms';
  import { goto, invalidateAll } from '$app/navigation';
  import { resolve } from '$app/paths';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const displayName = $derived(data.user.name || 'Usuário');
  const initial = $derived(displayName.charAt(0).toUpperCase());

  let submitting = $state(false);

  // While a button is being answered, every button is disabled, so one click sends one request.
  const submit: SubmitFunction = () => {
    submitting = true;
    return async ({ result, update }) => {
      await update();
      // Refused because the situation changed elsewhere: load it again so the buttons match.
      if (result.type === 'failure') await invalidateAll();
      submitting = false;
    };
  };
</script>

<svelte:head>
  <title>{displayName} | Perfil</title>
  <meta name="description" content="Perfil de participante do Arenium." />
</svelte:head>

<div class="page-container">
  <header class="top-bar">
    <button
      class="btn-back"
      type="button"
      aria-label="Voltar"
      onclick={() => goto(resolve('/dashboard'))}
    >
      ←
    </button>
    <h1 class="page-title">Perfil do participante</h1>
  </header>

  <main class="content">
    <section class="user-info" aria-labelledby="profile-name">
      {#if data.user.avatarUrl}
        <img class="avatar" src={data.user.avatarUrl} alt="Avatar de {displayName}" />
      {:else}
        <div class="avatar avatar-fallback" aria-hidden="true">{initial}</div>
      {/if}

      <div class="user-details">
        <h2 id="profile-name">{displayName}</h2>
        <p>Participante do Arenium</p>
      </div>
    </section>

    <section aria-label="Amizade" class="flex flex-col gap-3" data-testid="friendship">
      {#if form?.message}
        <Alert tone="warning">{form.message}</Alert>
      {/if}

      {#if data.isSelf}
        <a href={resolve('/perfil')} class="font-bold text-blue-800 hover:underline">
          Este é você. Ver meu perfil →
        </a>
      {:else if data.relation === 'none'}
        <form method="POST" action="?/request" use:enhance={submit}>
          <Button type="submit" loading={submitting} disabled={submitting}>Adicionar amigo</Button>
        </form>
      {:else if data.relation === 'sent'}
        <div class="flex flex-wrap items-center gap-3">
          <Badge tone="info">Pedido enviado</Badge>
          <form method="POST" action="?/cancel" use:enhance={submit}>
            <Button type="submit" variant="secondary" size="sm" disabled={submitting}>
              Cancelar pedido
            </Button>
          </form>
        </div>
      {:else if data.relation === 'received'}
        <p class="text-body text-navy-900">{displayName} quer ser seu amigo.</p>
        <div class="flex flex-wrap gap-3">
          <form method="POST" action="?/accept" use:enhance={submit}>
            <Button type="submit" variant="success" disabled={submitting}>Aceitar</Button>
          </form>
          <form method="POST" action="?/reject" use:enhance={submit}>
            <Button type="submit" variant="secondary" disabled={submitting}>Recusar</Button>
          </form>
        </div>
      {:else}
        <div class="flex flex-wrap items-center gap-3">
          <Badge tone="success">Amigos</Badge>
          <form method="POST" action="?/remove" use:enhance={submit}>
            <Button type="submit" variant="ghost" size="sm" disabled={submitting}>
              Remover amigo
            </Button>
          </form>
        </div>
      {/if}
    </section>
  </main>
</div>

<style>
  .page-container {
    display: flex;
    flex-direction: column;
    min-height: calc(100vh - 73px);
    background-color: #f9edd7;
    color: #001a32;
  }

  .top-bar {
    height: 68px;
    background-color: #001a32;
    color: #f9edd7;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 14px;
    flex-shrink: 0;
  }

  .btn-back {
    width: 40px;
    height: 40px;
    border-radius: 20px;
    border: none;
    background-color: #092e4c;
    color: #f9edd7;
    font-size: 18px;
    cursor: pointer;
  }

  .page-title {
    font-size: 18px;
    font-weight: 800;
    margin: 0;
  }

  .content {
    flex: 1;
    max-width: 620px;
    margin: 0 auto;
    width: 100%;
    padding: 24px 16px 32px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .user-info {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .avatar {
    width: 76px;
    height: 76px;
    border-radius: 50%;
    background-color: #001a32;
    color: #cf9612;
    border: 3px solid #cf9612;
    font-size: 30px;
    font-weight: 800;
    flex-shrink: 0;
    object-fit: cover;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .user-details {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .user-details h2 {
    font-size: 24px;
    font-weight: 800;
    line-height: 1.1;
    margin: 0;
  }

  .user-details p {
    color: #4a5c6e;
    font-size: 15px;
    margin: 0;
  }
</style>
