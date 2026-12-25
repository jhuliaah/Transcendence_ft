<script lang="ts">
  import { enhance, type SubmitFunction } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import { resolve } from '$app/paths';
  import CommunitySeal from '#lib/components/community/CommunitySeal.svelte';
  import OnlineStatus from '#lib/components/profile/OnlineStatus.svelte';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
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

  const title = 'text-xl font-extrabold text-navy-900';
  const card = 'divide-y divide-page overflow-hidden rounded-card bg-white';
  const row =
    'flex min-h-16 w-full items-center gap-3.5 px-4 py-3 text-left font-bold text-navy-900 sm:px-5.5';
  const action = `${row} transition hover:bg-surface-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500`;
</script>

<svelte:head>
  <title>Seu perfil | Arenium</title>
  <meta name="description" content="Gerencie seu perfil e suas preferências." />
</svelte:head>

{#snippet person(someone: (typeof data.friends)[number])}
  <Avatar name={nameOf(someone)} src={someone.avatarUrl} size="sm" tone={stableTone(someone.id)} />
  <span class="min-w-0 truncate text-[17px] font-extrabold">{nameOf(someone)}</span>
{/snippet}

<main class="mx-auto flex w-full max-w-page flex-col gap-8 px-5 pt-9 pb-14 md:px-6">
  <header class="flex flex-wrap items-center justify-between gap-5">
    <div class="flex max-w-full min-w-0 items-center gap-5.5">
      <Avatar name={displayName} src={data.user.avatarUrl} size="xl" tone="light" />
      <div class="min-w-0">
        <h1 class="text-h1 font-extrabold break-words text-navy-900">{displayName}</h1>
        <p class="break-words text-slate-body">{data.user.email}</p>
      </div>
    </div>
    <Button variant="secondary" size="sm" href={resolve('/perfil/editar')}>Editar perfil</Button>
  </header>

  <div class="flex flex-wrap items-start gap-x-10 gap-y-8">
    <div class="flex min-w-0 flex-[1_1_480px] flex-col gap-8 max-sm:basis-full">
      {#if form && 'message' in form}
        <Alert tone="danger">{form.message}</Alert>
      {/if}

      {#if data.friendRequests.length > 0}
        <section class="flex flex-col gap-3.5" aria-labelledby="friend-requests-title">
          <h2 id="friend-requests-title" class={title}>
            Pedidos de amizade ({data.friendRequests.length})
          </h2>
          <ul class={card}>
            {#each data.friendRequests as asker (asker.id)}
              <li class={[row, 'flex-wrap justify-between']}>
                <a
                  href={resolve('/perfil/[id]', { id: asker.id })}
                  class="flex min-w-0 items-center gap-3.5 rounded hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                >
                  {@render person(asker)}
                </a>
                <div class="flex gap-2">
                  <form method="POST" action="?/acceptFriend" use:enhance={submit}>
                    <input type="hidden" name="userId" value={asker.id} />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={answering}
                      aria-label="Aceitar pedido de {nameOf(asker)}">Aceitar</Button
                    >
                  </form>
                  <form method="POST" action="?/rejectFriend" use:enhance={submit}>
                    <input type="hidden" name="userId" value={asker.id} />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      disabled={answering}
                      aria-label="Recusar pedido de {nameOf(asker)}">Recusar</Button
                    >
                  </form>
                </div>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="flex flex-col gap-3.5" aria-labelledby="communities-title">
        <h2 id="communities-title" class={title}>Suas comunidades</h2>
        {#if data.communities.length > 0}
          <ul class={card}>
            {#each data.communities as community (community.id)}
              <li>
                <a href={resolve('/communities/[id]', { id: community.id })} class={action}>
                  <CommunitySeal id={community.id} name={community.name} size="sm" />
                  <span class="min-w-0 flex-1 truncate text-[17px] font-extrabold">
                    {community.name}
                  </span>
                  <span class="shrink-0 text-[15px] font-normal text-gray-600">
                    {community.role}
                  </span>
                </a>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="text-slate-body">Você ainda não participa de nenhuma comunidade.</p>
        {/if}
      </section>

      <section class="flex flex-col gap-3.5" aria-labelledby="friends-title">
        <h2 id="friends-title" class={title}>Amigos</h2>
        {#if data.friends.length > 0}
          <ul class={card}>
            {#each data.friends as friend (friend.id)}
              <li>
                <a href={resolve('/perfil/[id]', { id: friend.id })} class={action}>
                  {@render person(friend)}
                  <span class="ml-auto shrink-0"><OnlineStatus userId={friend.id} /></span>
                </a>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="text-slate-body">
            Nenhum amigo ainda. Para adicionar alguém, clique no nome da pessoa em uma conversa.
          </p>
        {/if}
      </section>
    </div>

    <section
      class="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 max-sm:basis-full"
      aria-labelledby="settings-title"
    >
      <h2 id="settings-title" class={title}>Configurações</h2>
      <div class={card}>
        <!-- A form with one button: it saves with or without JavaScript. -->
        <form method="POST" action="?/emailNotifications" use:enhance>
          <input type="hidden" name="enabled" value={String(!data.emailNotifications)} />
          <button
            class={[action, 'justify-between']}
            type="submit"
            role="checkbox"
            aria-checked={data.emailNotifications}
            aria-label="Receber avisos por e-mail"
            aria-describedby="email-notifications-hint"
          >
            <span>
              Receber avisos por e-mail
              <span id="email-notifications-hint" class="block text-meta font-normal text-gray-600">
                O envio ainda está sendo preparado. Sua escolha já fica salva.
              </span>
            </span>
            <span
              aria-hidden="true"
              class={[
                'flex size-6 shrink-0 items-center justify-center rounded-[4px] border-2',
                data.emailNotifications
                  ? 'border-blue-800 bg-blue-800 text-white'
                  : 'border-field bg-white'
              ]}
            >
              {#if data.emailNotifications}<Icon name="check" size={18} />{/if}
            </span>
          </button>
        </form>
        {#if form && 'settingsMessage' in form}
          <div class="p-4"><Alert tone="danger">{form.settingsMessage}</Alert></div>
        {/if}
        <a href={resolve('/perfil/dados')} class={action}>Exportar e importar dados</a>
        <form method="POST" action="/logout">
          <button type="submit" class={action}>Sair da conta</button>
        </form>
      </div>
    </section>
  </div>
</main>
