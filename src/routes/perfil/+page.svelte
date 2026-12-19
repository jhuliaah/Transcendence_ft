<script lang="ts">
  import { enhance, type SubmitFunction } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import { resolve } from '$app/paths';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import { stableTone } from '#lib/tones.ts';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const displayName = $derived(data.user.name || data.user.email);

  function nameOf(person: { name: string | null }): string {
    return person.name || 'Usuário';
  }

  let answering = $state(false);

  const submit: SubmitFunction = () => {
    answering = true;
    return async ({ result, update }) => {
      await update();
      // Refused because the situation changed elsewhere: load it again so the buttons match.
      if (result.type === 'failure') await invalidateAll();
      answering = false;
    };
  };
</script>

<svelte:head>
  <title>Seu perfil | Transcendence</title>
  <meta name="description" content="Gerencie seu perfil e suas preferências." />
</svelte:head>

<main class="content">
  <section class="user-info" aria-labelledby="profile-name">
    <Avatar name={displayName} size="xl" tone={stableTone(data.user.id)} />
    <div class="user-details">
      <h1 id="profile-name">{displayName}</h1>
      <p>{data.user.email}</p>
    </div>
  </section>

  {#if data.friendRequests.length > 0}
    <section class="section-group" aria-labelledby="friend-requests-title">
      {#if form?.message}
        <p class="form-error" role="alert">{form.message}</p>
      {/if}
      <h2 id="friend-requests-title" class="section-title">
        Pedidos de amizade ({data.friendRequests.length})
      </h2>
      <ul class="card">
        {#each data.friendRequests as person (person.id)}
          <li class="list-item person-item">
            <a href={resolve('/perfil/[id]', { id: person.id })} class="person-link">
              <Avatar
                name={nameOf(person)}
                src={person.avatarUrl}
                size="sm"
                tone={stableTone(person.id)}
              />
              <span class="comm-name">{nameOf(person)}</span>
            </a>
            <form method="POST" action="?/acceptFriend" use:enhance={submit}>
              <input type="hidden" name="userId" value={person.id} />
              <button
                class="small-button accept"
                type="submit"
                disabled={answering}
                aria-label="Aceitar pedido de {nameOf(person)}"
              >
                Aceitar
              </button>
            </form>
            <form method="POST" action="?/rejectFriend" use:enhance={submit}>
              <input type="hidden" name="userId" value={person.id} />
              <button
                class="small-button"
                type="submit"
                disabled={answering}
                aria-label="Recusar pedido de {nameOf(person)}"
              >
                Recusar
              </button>
            </form>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="section-group" aria-labelledby="friends-title">
    <h2 id="friends-title" class="section-title">Amigos ({data.friends.length})</h2>
    <div class="card">
      {#if data.friends.length > 0}
        <ul>
          {#each data.friends as friend (friend.id)}
            <li>
              <a
                href={resolve('/perfil/[id]', { id: friend.id })}
                class="list-item person-item person-link"
              >
                <Avatar
                  name={nameOf(friend)}
                  src={friend.avatarUrl}
                  size="sm"
                  tone={stableTone(friend.id)}
                />
                <span class="comm-name">{nameOf(friend)}</span>
                <span class="arrow" aria-hidden="true">›</span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty-state">
          Você ainda não tem amigos no Arenium. Abra o perfil de alguém para adicionar.
        </p>
      {/if}
    </div>
  </section>

  <section class="section-group" aria-labelledby="communities-title">
    <h2 id="communities-title" class="section-title">Suas comunidades</h2>
    <div class="card">
      {#if data.communities.length > 0}
        <ul>
          {#each data.communities as community (community.id)}
            <li>
              <a
                href={resolve('/communities/[id]', { id: community.id })}
                class="list-item community-item person-link"
              >
                <CommunitySeal id={community.id} name={community.name} size="sm" />
                <span class="comm-name">{community.name}</span>
                <span class="badge">{community.role}</span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty-state">Você ainda não participa de nenhuma comunidade.</p>
      {/if}
    </div>
  </section>

  <section class="section-group" aria-labelledby="settings-title">
    <h2 id="settings-title" class="section-title">Configurações</h2>
    <div class="card">
      <a class="list-item settings-item" href={resolve('/notificacoes')}>
        Avisos <span class="arrow" aria-hidden="true">›</span>
      </a>

      <!-- A form with one button: it saves with or without JavaScript. -->
      <form method="POST" action="?/emailNotifications" use:enhance>
        <input type="hidden" name="enabled" value={String(!data.emailNotifications)} />
        <button
          class="list-item settings-item"
          type="submit"
          role="switch"
          aria-checked={data.emailNotifications}
          aria-label="Avisos por e-mail"
          aria-describedby="email-notifications-hint"
        >
          <span>
            Avisos por e-mail
            <span id="email-notifications-hint" class="settings-hint">
              O envio ainda está sendo preparado. Sua escolha já fica salva.
            </span>
          </span>
          <span class:active={data.emailNotifications} class="toggle-track" aria-hidden="true">
            <span class="toggle-thumb"></span>
          </span>
        </button>
      </form>
      {#if form && 'settingsMessage' in form}
        <p class="form-error settings-error" role="alert">{form.settingsMessage}</p>
      {/if}

      <a class="list-item settings-item" href={resolve('/(legal)/privacidade')}>
        Política de Privacidade <span class="arrow" aria-hidden="true">›</span>
      </a>
      <a class="list-item settings-item" href={resolve('/(legal)/termos')}>
        Termos de Serviço <span class="arrow" aria-hidden="true">›</span>
      </a>
    </div>
  </section>

  <form method="POST" action="/logout">
    <button class="btn-logout" type="submit">Sair da conta</button>
  </form>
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

  .user-details p,
  .section-title {
    color: var(--color-gray-600);
  }

  .user-details p {
    font-size: 15px;
    margin: 0;
  }

  .section-group,
  form:has(.btn-logout) {
    max-width: 620px;
  }

  .section-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .section-title {
    font-size: 14px;
    font-weight: 800;
    margin: 0;
  }

  .card {
    background-color: #fffbfc;
    border-radius: 20px;
    display: flex;
    flex-direction: column;
    padding: 4px 0;
  }

  .list-item {
    display: flex;
    align-items: center;
    padding: 16px;
    border: none;
    background: transparent;
    cursor: pointer;
    color: #001a32;
    width: 100%;
    text-align: left;
  }

  .community-item {
    gap: 12px;
    padding: 10px 16px;
  }

  .comm-name {
    flex: 1;
    font-size: 15px;
    font-weight: 700;
  }

  .badge {
    font-size: 11px;
    font-weight: 800;
    background-color: #001a32;
    color: #f9edd7;
    border-radius: 6px;
    padding: 3px 8px;
  }

  .person-item {
    gap: 12px;
    padding: 10px 16px;
  }

  .person-link {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    color: #001a32;
    text-decoration: none;
  }

  .small-button {
    border: 1.5px solid #001a32;
    background: transparent;
    color: #001a32;
    border-radius: 999px;
    padding: 6px 14px;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
  }

  .small-button.accept {
    background-color: #148a63;
    border-color: #148a63;
    color: #fff;
  }

  .small-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .form-error {
    color: #b32e16;
    font-size: 14px;
    font-weight: 700;
    margin: 0;
  }

  .empty-state {
    color: var(--color-gray-600);
    font-size: 14px;
    margin: 0;
    padding: 16px;
  }

  .settings-item {
    justify-content: space-between;
    font-size: 15px;
    font-weight: 700;
    border-bottom: 1px solid rgb(0 26 50 / 8%);
  }

  .settings-hint {
    display: block;
    margin-top: 2px;
    font-size: 13px;
    font-weight: 400;
    color: var(--color-gray-600);
  }

  .settings-error {
    padding: 12px 16px;
  }

  a.settings-item:last-child {
    border-bottom: none;
  }

  .arrow {
    color: var(--color-gray-600);
    font-size: 18px;
  }

  .toggle-track {
    width: 46px;
    height: 28px;
    border-radius: 14px;
    background-color: #a0aab5;
    display: flex;
    align-items: center;
    padding: 3px;
    box-sizing: border-box;
    transition: background-color 0.3s ease;
  }

  .toggle-track.active {
    background-color: #0b523d;
    justify-content: flex-end;
  }

  .toggle-thumb {
    width: 22px;
    height: 22px;
    border-radius: 11px;
    background-color: #fff;
    box-shadow: 0 2px 4px rgb(0 0 0 / 10%);
  }

  .btn-logout {
    width: 100%;
    height: 48px;
    border: 1.5px solid #b32e16;
    border-radius: 14px;
    background: transparent;
    color: #b32e16;
    font-size: 15px;
    font-weight: 800;
    cursor: pointer;
    margin-top: 4px;
  }

  .btn-logout:hover {
    background-color: rgb(179 46 22 / 10%);
  }

  @media (min-width: 48rem) {
    .content {
      padding-inline: 24px;
    }
  }
</style>
