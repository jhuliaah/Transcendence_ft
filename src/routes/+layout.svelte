<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import favicon from '#lib/assets/favicon.svg';
  import logo from '#lib/assets/arenium_logo.png';
  import { startAutoRefresh } from '#lib/auto-refresh.ts';
  import { LIVE_DATA } from '#lib/live-data.ts';
  import '@fontsource-variable/nunito-sans';
  import '../app.css';
  import type { LayoutProps } from './$types';
  import NotificationsLink from '../lib/components/notifications/NotificationsLink.svelte';
  import Avatar from '../lib/components/ui/Avatar.svelte';
  import { presence } from '../lib/presence/presence-store.svelte';

  let { children, data }: LayoutProps = $props();

  onMount(() => startAutoRefresh(() => invalidate(LIVE_DATA)));

  // Being on any page while logged in counts as online. The id, not the object, so that
  // reloading the page data does not reconnect.
  const userId = $derived(data.user?.id);

  $effect(() => {
    if (!userId) return;

    presence.connect();
    return () => presence.disconnect();
  });

  // The conversation fills the window: full-width header and no footer.
  const isChat = $derived(page.route.id === '/communities/[id]' && Boolean(page.data.chat));
  const path = $derived(page.url.pathname);

  const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500';

  const navLink = `inline-flex min-h-11 items-center border-b-[3px] px-2 text-[15px] font-bold whitespace-nowrap transition hover:text-white sm:px-3 ${focusRing}`;

  function state(current: boolean): string {
    return current ? 'border-gold-500 text-white' : 'border-transparent text-blue-200';
  }

  const footerLink = `inline-flex min-h-11 items-center rounded font-semibold underline underline-offset-[3px] hover:text-navy-900 ${focusRing}`;
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<!-- The conversation takes exactly the window, whatever the height of the header; only very short
     windows scroll. -->
<div class={['flex flex-col', isChat ? 'h-dvh min-h-[600px]' : 'min-h-dvh']}>
  <header class="shrink-0 bg-navy-900 text-white">
    <div
      class={[
        'flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5',
        isChat ? 'px-5' : 'mx-auto max-w-page px-5 md:px-6'
      ]}
    >
      <a
        href={resolve('/')}
        aria-label="Arenium, ir para o início"
        class="flex min-h-11 shrink-0 items-center gap-2.5 rounded-item {focusRing}"
      >
        <img src={logo} alt="" class="h-9 w-auto" />
        <span class="text-heading font-extrabold">Arenium</span>
      </a>

      <nav aria-label="Principal" class="flex max-w-full min-w-0 items-center gap-1.5 max-sm:-ml-2">
        <a
          href={resolve('/')}
          aria-current={path === resolve('/') ? 'page' : undefined}
          class={[navLink, state(path === resolve('/'))]}
        >
          Início
        </a>

        {#if data.user}
          {@const name = data.user.name || data.user.email}
          {@const onProfile = path === resolve('/perfil')}
          {@const onNotifications = path === resolve('/notificacoes')}

          <NotificationsLink
            unreadCount={data.unreadNotificationCount}
            current={onNotifications}
            class={[navLink, state(onNotifications)]}
          />

          <a
            href={resolve('/perfil')}
            aria-current={onProfile ? 'page' : undefined}
            class={[navLink, state(onProfile), 'min-w-0 gap-2 text-white']}
          >
            <!-- Always light: some of the stable tones would vanish on the navy header. -->
            <Avatar {name} src={data.user.avatarUrl} size="2xs" tone="light" />
            <span class="max-w-28 truncate sm:max-w-48">{name}</span>
          </a>
        {:else}
          <a
            href={resolve('/login')}
            aria-current={path === resolve('/login') ? 'page' : undefined}
            class={[navLink, state(path === resolve('/login'))]}
          >
            Entrar
          </a>
          <a
            href={resolve('/cadastro')}
            aria-current={path === resolve('/cadastro') ? 'page' : undefined}
            class="ml-1 inline-flex min-h-11 items-center rounded-full border-thin border-blue-200 px-4 text-label font-bold whitespace-nowrap transition hover:bg-navy-800 {focusRing}"
          >
            Criar conta
          </a>
        {/if}
      </nav>
    </div>
  </header>

  <div class={['flex-1', isChat && 'min-h-0']}>
    {@render children()}
  </div>

  {#if !isChat}
    <footer class="border-t border-sand">
      <nav
        aria-label="Rodapé"
        class="mx-auto flex max-w-page flex-wrap items-center gap-x-6 px-5 py-2.5 text-label text-gray-600 md:px-6"
      >
        <span>© 2026 Arenium</span>
        <a href={resolve('/(legal)/privacidade')} class={footerLink}>Política de Privacidade</a>
        <a href={resolve('/(legal)/termos')} class={footerLink}>Termos de Serviço</a>
        {#if !data.user && path === resolve('/')}
          <a href="https://www.arenium.org/" class={footerLink}>Conheça a Arenium</a>
        {/if}
      </nav>
    </footer>
  {/if}
</div>
