<script lang="ts">
  import { untrack } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import Button from '#lib/components/ui/Button.svelte';
  import Select from '#lib/components/ui/Select.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import { MAX_QUERY_LENGTH, type CommunitySearch } from '#lib/schemas/community-search.ts';

  interface Props {
    search: CommunitySearch;
    isAuthenticated: boolean;
  }

  let { search, isAuthenticated }: Props = $props();

  let fields = $state.raw(untrack(() => search));

  afterNavigate(() => {
    fields = search;
  });

  const ENTRY = [
    { value: 'all', label: 'Qualquer entrada' },
    { value: 'open', label: 'Entrada aberta' },
    { value: 'approval', label: 'Com aprovação' }
  ];
  const MINE = [
    { value: 'all', label: 'Todas' },
    { value: 'member', label: 'Em que participo' },
    { value: 'other', label: 'Em que não participo' }
  ];
  const SORT = [
    { value: 'recent', label: 'Mais recentes' },
    { value: 'name', label: 'Nome (A–Z)' },
    { value: 'members', label: 'Mais membros' }
  ];
</script>

<!-- A GET form: it works without JavaScript, the address can be shared, and sending it starts
     again at the first page. The key refills the fields when the address changes. -->
{#key fields}
  <form
    role="search"
    aria-label="Buscar comunidades"
    action={resolve('/communities')}
    class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    data-sveltekit-noscroll
    data-sveltekit-keepfocus
  >
    <TextField
      label="Nome ou descrição"
      name="q"
      type="search"
      maxlength={MAX_QUERY_LENGTH}
      value={fields.q}
      class="sm:col-span-2 lg:col-span-3"
    />
    <Select label="Entrada" name="entry" options={ENTRY} value={fields.entry} />
    {#if isAuthenticated}
      <Select label="Participação" name="mine" options={MINE} value={fields.mine} />
    {/if}
    <Select label="Ordenar por" name="sort" options={SORT} value={fields.sort} />
    <div class="flex flex-wrap justify-end gap-3 sm:col-span-2 lg:col-span-3">
      <Button variant="secondary" href={resolve('/communities')}>Limpar</Button>
      <Button type="submit">Buscar</Button>
    </div>
  </form>
{/key}
