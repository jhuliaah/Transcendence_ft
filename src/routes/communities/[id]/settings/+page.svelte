<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Modal from '#lib/components/ui/Modal.svelte';
  import Select from '#lib/components/ui/Select.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  // After a failed submit keep what the user typed; otherwise show the saved values.
  const current = $derived(form?.values ?? data.community);

  let confirmOpen = $state(false);
  let removing = $state(false);
  let removeError = $state<string | null>(null);

  const removeErrors: Record<number, string> = {
    401: 'Sua sessão expirou. Entre novamente para continuar.',
    403: 'Somente o proprietário pode remover a comunidade.',
    404: 'Esta comunidade não está mais disponível.',
    409: 'A comunidade foi alterada ao mesmo tempo. Tente novamente.',
    410: 'Esta comunidade já foi removida.'
  };

  // The server decides who may remove the community; this page only asks and reports.
  async function removeCommunity() {
    removing = true;
    removeError = null;

    try {
      const response = await fetch(resolve('/communities/[id]', { id: data.community.id }), {
        method: 'DELETE'
      });

      if (response.status === 204) {
        // resolve() cannot carry a query string; the path itself is resolved above.
        // eslint-disable-next-line svelte/no-navigation-without-resolve
        await goto(`${resolve('/communities')}?removida=1`);
        return;
      }

      removeError = removeErrors[response.status] ?? 'Não foi possível remover a comunidade.';
    } catch {
      removeError =
        'Não foi possível remover a comunidade. Verifique sua conexão e tente novamente.';
    } finally {
      removing = false;
      confirmOpen = false;
    }
  }
</script>

<svelte:head>
  <title>Configurações | Arenium</title>
  <meta name="description" content="Edite as configurações da sua comunidade." />
</svelte:head>

<main class="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-9">
  <div>
    <h1 class="text-h1 font-extrabold text-navy-900">Configurações</h1>
    <p class="mt-2 text-slate-body">Só quem é dono da comunidade pode mudar estes dados.</p>
  </div>

  {#if form?.success}
    <Alert tone="success">Configurações salvas.</Alert>
  {/if}

  {#if form?.message}
    <Alert tone="danger">{form.message}</Alert>
  {/if}

  <form method="POST" class="flex flex-col gap-5">
    <TextField
      label="Nome da comunidade"
      name="name"
      required
      maxlength={100}
      value={current.name}
      error={form?.errors?.name?.[0]}
    />
    <TextArea
      label="Descrição"
      name="description"
      maxlength={2000}
      hint="Conte para que serve a comunidade."
      value={current.description ?? ''}
      error={form?.errors?.description?.[0]}
    />
    <div class="flex flex-col gap-1.5">
      <Select
        label="Quem pode ver"
        name="visibility"
        options={[
          { value: 'PUBLIC', label: 'Pública' },
          { value: 'PRIVATE', label: 'Privada' }
        ]}
        value={current.visibility}
        error={form?.errors?.visibility?.[0]}
      />
      <p class="text-meta text-gray-600">
        A pública aparece na lista de comunidades. A privada só é vista por quem participa ou foi
        convidado.
      </p>
    </div>
    <div class="flex flex-col gap-1.5">
      <Select
        label="Como participar"
        name="joinPolicy"
        options={[
          { value: 'OPEN', label: 'Entrada aberta' },
          { value: 'APPROVAL', label: 'Com aprovação' }
        ]}
        value={current.joinPolicy}
        error={form?.errors?.joinPolicy?.[0]}
      />
      <p class="text-meta text-gray-600">
        Mudar esta opção não altera os pedidos que já estão pendentes.
      </p>
    </div>
    <div class="flex flex-wrap justify-end gap-3">
      <Button variant="secondary" href={resolve('/communities/[id]', { id: data.community.id })}>
        Voltar
      </Button>
      <Button type="submit" variant="accent">Salvar</Button>
    </div>
  </form>

  <section class="mt-4 border-t border-line pt-8" aria-labelledby="remove-community-title">
    <h2 id="remove-community-title" class="mb-2 text-xl font-extrabold text-navy-900">
      Remover comunidade
    </h2>

    <p class="mb-4 text-gray-600">
      A comunidade deixa de aparecer para todos e ninguém mais consegue usá-la. Os dados históricos,
      como membros e convites, são preservados. Esta ação não pode ser desfeita.
    </p>

    {#if removeError}
      <Alert tone="danger" class="mb-4">{removeError}</Alert>
    {/if}

    <Button variant="danger" onclick={() => (confirmOpen = true)}>Remover comunidade</Button>
  </section>

  <Modal title="Remover esta comunidade?" bind:open={confirmOpen}>
    <p class="text-ink">
      A comunidade <strong>{current.name}</strong> deixará de estar disponível. Os membros serão avisados
      e os convites e pedidos de entrada pendentes não poderão mais ser usados.
    </p>

    {#snippet footer()}
      <Button variant="secondary" onclick={() => (confirmOpen = false)} disabled={removing}>
        Cancelar
      </Button>
      <Button variant="danger" loading={removing} onclick={removeCommunity}>
        Sim, remover comunidade
      </Button>
    {/snippet}
  </Modal>
</main>
