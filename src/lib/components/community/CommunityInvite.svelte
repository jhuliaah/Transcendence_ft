<script lang="ts">
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Modal from '#lib/components/ui/Modal.svelte';
  import SearchInput from '#lib/components/ui/SearchInput.svelte';

  type Candidate = {
    id: string;
    name: string | null;
    avatarUrl: string | null;
    invited: boolean;
  };

  interface Props {
    communityId: string;
    communityName: string;
  }

  let { communityId, communityName }: Props = $props();

  let open = $state(false);
  let query = $state('');
  let people = $state<Candidate[]>([]);
  let source = $state<'friends' | 'search'>('friends');
  let loading = $state(false);
  let loadError = $state('');
  let message = $state('');
  let sendingId = $state<string | null>(null);
  let latestRequest = 0;

  $effect(() => {
    if (!open) return;
    const search = query;
    const timer = setTimeout(() => load(search), search.trim() ? 250 : 0);
    return () => clearTimeout(timer);
  });

  function start() {
    query = '';
    message = '';
    open = true;
  }

  async function load(search: string) {
    const request = ++latestRequest;
    loading = true;
    loadError = '';

    try {
      const params = new URLSearchParams({ q: search });
      const response = await fetch(`/communities/${communityId}/invitations/candidates?${params}`);
      if (request !== latestRequest) return;

      if (!response.ok) {
        people = [];
        loadError =
          response.status === 403
            ? 'Você não tem permissão para convidar pessoas.'
            : 'Não foi possível carregar as pessoas. Tente novamente.';
        return;
      }

      const body: { source: 'friends' | 'search'; people: Candidate[] } = await response.json();
      source = body.source;
      people = body.people;
    } catch {
      if (request === latestRequest) loadError = 'Erro de conexão. Tente novamente.';
    } finally {
      if (request === latestRequest) loading = false;
    }
  }

  async function invite(person: Candidate) {
    if (sendingId) return;

    const displayName = person.name || 'Usuário';
    sendingId = person.id;
    message = '';

    try {
      const response = await fetch(`/communities/${communityId}/invitations`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ invitedUserId: person.id })
      });
      const body: { error?: string } = response.ok ? {} : await response.json().catch(() => ({}));

      if (response.ok || body.error === 'ALREADY_PENDING') {
        people = people.map((item) => (item.id === person.id ? { ...item, invited: true } : item));
        message = `Convite enviado para ${displayName}.`;
      } else if (body.error === 'ALREADY_MEMBER') {
        people = people.filter((item) => item.id !== person.id);
        message = `${displayName} já é membro da comunidade.`;
      } else if (response.status === 403) {
        message = 'Você não tem permissão para convidar pessoas.';
      } else {
        message = 'Não foi possível enviar o convite. Tente novamente.';
      }
    } catch {
      message = 'Erro de conexão. Tente novamente.';
    } finally {
      sendingId = null;
    }
  }
</script>

<Button variant="secondary" size="xs" onclick={start}>Convidar</Button>

<Modal title="Convidar para {communityName}" bind:open>
  <SearchInput label="Buscar pessoa pelo nome" placeholder="Buscar pelo nome" bind:value={query} />

  <p class="text-meta text-gray-600">
    {source === 'friends'
      ? 'Seus amigos que ainda não participam. Digite pelo menos 2 letras para buscar outras pessoas.'
      : 'Pessoas com esse nome que ainda não participam.'}
  </p>

  {#if loadError}
    <p class="text-label font-bold text-red-700" role="alert">{loadError}</p>
  {:else if people.length === 0 && !loading}
    <p class="text-body text-gray-600">
      {source === 'friends'
        ? 'Nenhum amigo para convidar. Busque a pessoa pelo nome.'
        : 'Ninguém encontrado com esse nome.'}
    </p>
  {:else}
    <ul class="flex max-h-72 flex-col overflow-y-auto" aria-busy={loading}>
      {#each people as person (person.id)}
        {@const displayName = person.name || 'Usuário'}
        <li class="flex items-center gap-3 py-2">
          <Avatar name={displayName} src={person.avatarUrl} size="2xs" />
          <span class="min-w-0 flex-1 truncate text-label font-bold text-ink">{displayName}</span>
          {#if person.invited}
            <Badge tone="success">Convidado</Badge>
          {:else}
            <Button
              variant="secondary"
              size="xs"
              aria-label="Convidar {displayName}"
              loading={sendingId === person.id}
              onclick={() => invite(person)}
            >
              Convidar
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  <p class="text-label font-bold text-ink" role="status">{message}</p>

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (open = false)}>Fechar</Button>
  {/snippet}
</Modal>
