<script lang="ts">
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import Button from '#lib/components/ui/Button.svelte';
  import Modal from '#lib/components/ui/Modal.svelte';

  interface Props {
    communityId: string;
    communityName: string;
    visibility: 'PUBLIC' | 'PRIVATE';
    joinPolicy: 'OPEN' | 'APPROVAL';
  }

  let { communityId, communityName, visibility, joinPolicy }: Props = $props();

  const comingBack = $derived(
    visibility === 'PRIVATE'
      ? 'Para voltar, você vai precisar de um novo convite.'
      : joinPolicy === 'OPEN'
        ? 'Você pode voltar quando quiser.'
        : 'Para voltar, será preciso pedir para entrar de novo.'
  );

  let confirmOpen = $state(false);
  let leaving = $state(false);
  let errorMessage = $state('');

  function open() {
    errorMessage = '';
    confirmOpen = true;
  }

  async function leave() {
    if (leaving) return;

    leaving = true;
    errorMessage = '';

    try {
      const response = await fetch(`/communities/${communityId}/leave`, { method: 'POST' });

      if (!response.ok) {
        const body = await response.json().catch(() => null);

        errorMessage =
          body?.error === 'LAST_OWNER'
            ? 'Você é o único proprietário e não pode sair. Para encerrá-la, remova a comunidade nas configurações.'
            : response.status === 404 || response.status === 409
              ? 'A sua participação nesta comunidade mudou. Recarregue a página.'
              : 'Não foi possível sair. Tente novamente.';
        return;
      }

      confirmOpen = false;
      await goto(resolve('/communities'), { invalidateAll: true });
    } catch {
      errorMessage = 'Erro de conexão. Tente novamente.';
    } finally {
      leaving = false;
    }
  }
</script>

<div class="px-5 py-4">
  <Button variant="danger" size="sm" block onclick={open}>Sair da comunidade</Button>
</div>

<Modal title="Sair de {communityName}?" bind:open={confirmOpen}>
  <p class="text-body text-ink">
    Você deixa de ver o chat e as votações, e sai das tarefas em que participa. Seus votos e
    mensagens continuam registrados. {comingBack}
  </p>
  {#if errorMessage}
    <p class="text-label font-bold text-red-700" role="alert">{errorMessage}</p>
  {/if}
  {#snippet footer()}
    <Button variant="secondary" onclick={() => (confirmOpen = false)}>Cancelar</Button>
    <Button variant="danger" loading={leaving} onclick={leave}>Sair</Button>
  {/snippet}
</Modal>
