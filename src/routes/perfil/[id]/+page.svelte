<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const displayName = $derived(data.user.name || 'Usuário');
  const initial = $derived(displayName.charAt(0).toUpperCase());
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
