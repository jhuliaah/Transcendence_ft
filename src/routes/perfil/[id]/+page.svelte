<script lang="ts">
  import { enhance, type SubmitFunction } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import { resolve } from '$app/paths';
  import OnlineStatus from '#lib/components/profile/OnlineStatus.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import { stableTone } from '#lib/tones.ts';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const displayName = $derived(data.user.name || 'Usuário');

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

<main class="content">
  <section class="user-info" aria-labelledby="profile-name">
    <Avatar
      name={displayName}
      src={data.user.avatarUrl}
      size="xl"
      tone={stableTone(data.user.id)}
    />

    <div class="user-details">
      <h1 id="profile-name">{displayName}</h1>
      <p>Participante do Arenium</p>
      {#if data.relation === 'friends'}
        <OnlineStatus userId={data.user.id} />
      {/if}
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

<style>
  .content {
    flex: 1;
    max-width: var(--container-page);
    color: var(--color-navy-900);
    margin: 0 auto;
    width: 100%;
    padding: 36px 20px 56px;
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

  .user-details {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .user-details h1 {
    font-size: var(--text-h1);
    font-weight: 800;
    line-height: 1.1;
    margin: 0;
  }

  .user-details p {
    color: var(--color-gray-600);
    font-size: 15px;
    margin: 0;
  }

  @media (min-width: 48rem) {
    .content {
      padding-inline: 24px;
    }
  }
</style>
