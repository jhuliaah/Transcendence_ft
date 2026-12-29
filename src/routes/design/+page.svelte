<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import Alert from '#lib/components/ui/Alert.svelte';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Badge from '#lib/components/ui/Badge.svelte';
  import Button from '#lib/components/ui/Button.svelte';
  import Card from '#lib/components/ui/Card.svelte';
  import Divider from '#lib/components/ui/Divider.svelte';
  import EmptyState from '#lib/components/ui/EmptyState.svelte';
  import FilterChip from '#lib/components/ui/FilterChip.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
  import IconButton from '#lib/components/ui/IconButton.svelte';
  import Modal from '#lib/components/ui/Modal.svelte';
  import NavRow from '#lib/components/ui/NavRow.svelte';
  import ProgressBar from '#lib/components/ui/ProgressBar.svelte';
  import SearchInput from '#lib/components/ui/SearchInput.svelte';
  import SegmentedControl from '#lib/components/ui/SegmentedControl.svelte';
  import Select from '#lib/components/ui/Select.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';
  import Toggle from '#lib/components/ui/Toggle.svelte';
  import { iconNames } from '#lib/design/icons.ts';
  import { colorGroups, radii, typeScale } from '#lib/design/tokens.ts';

  let hydrated = $state(false);
  let modalOpen = $state(false);
  let tab = $state('mine');
  let notifications = $state(true);
  let filterOpen = $state(true);
  let filterDone = $state(false);
  let uf = $state('');
  let search = $state('');

  const sections = [
    { id: 'cores', label: 'Cores' },
    { id: 'tipografia', label: 'Tipografia' },
    { id: 'forma', label: 'Raios e sombras' },
    { id: 'icones', label: 'Ícones' },
    { id: 'botoes', label: 'Botões' },
    { id: 'campos', label: 'Campos' },
    { id: 'selecao', label: 'Seleção' },
    { id: 'feedback', label: 'Feedback' },
    { id: 'estrutura', label: 'Estrutura' }
  ];

  onMount(() => {
    hydrated = true;
  });
</script>

<svelte:head>
  <title>Design system | Arenium</title>
  <meta name="description" content="Cores, tipografia, ícones e componentes do Arenium." />
</svelte:head>

<main class="pb-16 text-navy-900" data-hydrated={hydrated ? 'true' : 'false'}>
  <div class="mx-auto flex max-w-page flex-col gap-10 px-5 py-10 md:px-6">
    <header class="flex flex-col gap-3">
      <p class="text-label font-extrabold tracking-wide text-gold-800 uppercase">Arenium</p>
      <h1 class="text-display font-extrabold">Design system</h1>
      <p class="max-w-2xl text-body text-gray-600">
        Tokens e componentes reutilizáveis da interface. Cada componente fica em
        <code class="rounded-item bg-white px-1.5 py-0.5 text-meta">src/lib/components/ui</code> e aceita
        os atributos nativos do elemento HTML.
      </p>
      <nav aria-label="Seções" class="flex flex-wrap gap-2 pt-2">
        {#each sections as section (section.id)}
          <a
            href="#{section.id}"
            class="rounded-full bg-white px-3.5 py-1.5 text-label font-bold text-navy-800 hover:bg-surface-1"
          >
            {section.label}
          </a>
        {/each}
      </nav>
    </header>

    <section id="cores" aria-labelledby="cores-title" class="flex flex-col gap-4">
      <h2 id="cores-title" class="text-heading font-extrabold">Cores</h2>
      {#each colorGroups as group (group.name)}
        <div class="flex flex-col gap-2">
          <h3 class="text-label font-extrabold text-gray-600">{group.name}</h3>
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {#each group.tokens as token (token)}
              <li class="overflow-hidden rounded-sub border-thin border-line bg-white">
                <div class="h-14" style="background-color: var(--color-{token})"></div>
                <p class="px-2.5 py-2 text-meta font-bold">{token}</p>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </section>

    <section id="tipografia" aria-labelledby="tipografia-title" class="flex flex-col gap-4">
      <h2 id="tipografia-title" class="text-heading font-extrabold">Tipografia</h2>
      <p class="text-body text-gray-600">Nunito Sans, pesos 400 a 800.</p>
      <Card padding="none" class="divide-y divide-line">
        {#each typeScale as type (type.token)}
          <div class="flex flex-col gap-1 p-4 md:flex-row md:items-baseline md:gap-6">
            <span class="w-28 shrink-0 text-meta font-bold text-gray-500">text-{type.token}</span>
            <span class="flex-1 {type.className}">Comunidade que decide junto</span>
            <span class="text-meta text-gray-500">{type.usage}</span>
          </div>
        {/each}
      </Card>
    </section>

    <section id="forma" aria-labelledby="forma-title" class="flex flex-col gap-4">
      <h2 id="forma-title" class="text-heading font-extrabold">Raios e sombras</h2>
      <div class="flex flex-wrap gap-4">
        {#each radii as radius (radius.token)}
          <div class="flex flex-col items-center gap-2">
            <div class="size-20 border-thin border-navy-800 bg-white {radius.className}"></div>
            <span class="text-meta font-bold">{radius.token} · {radius.value}</span>
          </div>
        {/each}
        <div class="flex flex-col items-center gap-2">
          <div class="size-20 rounded-full bg-gold-500 shadow-fab"></div>
          <span class="text-meta font-bold">shadow-fab</span>
        </div>
      </div>
    </section>

    <section id="icones" aria-labelledby="icones-title" class="flex flex-col gap-4">
      <h2 id="icones-title" class="text-heading font-extrabold">Ícones</h2>
      <p class="text-body text-gray-600">
        Desenhados para o Arenium em grade de 24×24, traço de 2px. Decorativos por padrão; com
        <code class="text-meta">label</code> viram imagem acessível.
      </p>
      <ul class="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-8">
        {#each iconNames as name (name)}
          <li
            class="flex flex-col items-center gap-2 rounded-sub border-thin border-line bg-white p-3"
          >
            <Icon {name} size={24} />
            <span class="text-micro text-gray-600">{name}</span>
          </li>
        {/each}
      </ul>
    </section>

    <section id="botoes" aria-labelledby="botoes-title" class="flex flex-col gap-4">
      <h2 id="botoes-title" class="text-heading font-extrabold">Botões</h2>
      <Card>
        <div class="flex flex-wrap items-center gap-3">
          <Button>Primário</Button>
          <Button variant="accent">Destaque</Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="success">Sucesso</Button>
          <Button variant="danger">Perigo</Button>
          <Button variant="ghost">Link</Button>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <Button size="lg">Grande</Button>
          <Button size="md">Médio</Button>
          <Button size="sm">Pequeno</Button>
          <Button size="xs" variant="secondary">Participar</Button>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <Button loading>Salvando</Button>
          <Button disabled>Desabilitado</Button>
          <Button variant="secondary" href={resolve('/perfil')}>
            {#snippet icon()}<Icon name="user" size={18} />{/snippet}
            Como link
          </Button>
        </div>
        <Button block size="lg">
          {#snippet icon()}<Icon name="arrow-right" size={18} />{/snippet}
          Largura total
        </Button>
        <div class="flex flex-wrap items-center gap-3">
          <IconButton icon="arrow-left" label="Voltar" variant="solid" />
          <IconButton icon="plus" label="Adicionar" />
          <IconButton icon="send" label="Enviar" variant="ghost" />
          <IconButton icon="close" label="Fechar" size="sm" />
          <IconButton icon="settings" label="Configurações" size="lg" />
        </div>
      </Card>
    </section>

    <section id="campos" aria-labelledby="campos-title" class="flex flex-col gap-4">
      <h2 id="campos-title" class="text-heading font-extrabold">Campos</h2>
      <Card>
        <div class="grid gap-4 md:grid-cols-2">
          <TextField label="Nome" placeholder="Como a galera vai te chamar" />
          <TextField label="E-mail" type="email" value="julia@example.com" readonly />
          <TextField label="Senha" type="password" hint="Pelo menos 8 caracteres." />
          <TextField label="Cidade" value="Sã Paulo" error="Confira o nome da cidade." />
          <Select
            label="Estado"
            placeholder="Selecione"
            bind:value={uf}
            options={[
              { value: 'SP', label: 'São Paulo' },
              { value: 'RJ', label: 'Rio de Janeiro' },
              { value: 'MG', label: 'Minas Gerais' }
            ]}
          />
          <SearchInput label="Buscar comunidades" bind:value={search} />
        </div>
        <TextArea label="Sobre a comunidade" placeholder="Conte o propósito do grupo" />
      </Card>
    </section>

    <section id="selecao" aria-labelledby="selecao-title" class="flex flex-col gap-4">
      <h2 id="selecao-title" class="text-heading font-extrabold">Seleção</h2>
      <Card>
        <SegmentedControl
          label="Comunidades"
          bind:value={tab}
          options={[
            { value: 'mine', label: 'Minhas' },
            { value: 'discover', label: 'Descobrir' }
          ]}
        />
        <div class="flex flex-wrap gap-2">
          <FilterChip bind:pressed={filterOpen}>Em votação</FilterChip>
          <FilterChip bind:pressed={filterDone}>Concluídos</FilterChip>
        </div>
        <Toggle
          label="Avisos por e-mail"
          description="Receba um resumo das votações."
          bind:checked={notifications}
        />
      </Card>
    </section>

    <section id="feedback" aria-labelledby="feedback-title" class="flex flex-col gap-4">
      <h2 id="feedback-title" class="text-heading font-extrabold">Feedback</h2>
      <Card>
        <div class="flex flex-wrap gap-2">
          <Badge>Reportado</Badge>
          <Badge tone="info">Convidado</Badge>
          <Badge tone="success">Membro</Badge>
          <Badge tone="warning">Pedido pendente</Badge>
          <Badge tone="danger">Removido</Badge>
          <Badge tone="brand">Proprietário</Badge>
        </div>
        <ProgressBar label="Arrecadação" value={68} showValue />
        <ProgressBar label="Execução" value={35} tone="green" showValue />
        <Alert tone="info" title="Votação aberta">A proposta fecha em 2 dias.</Alert>
        <Alert tone="success">Perfil atualizado.</Alert>
        <Alert tone="warning" title="Atenção">Faltam 3 votos para o quórum.</Alert>
        <Alert tone="danger">Não foi possível salvar. Tente novamente.</Alert>
        <EmptyState
          icon="users"
          title="Nada encontrado por aqui."
          description="Tente outro termo de busca."
        />
      </Card>
    </section>

    <section id="estrutura" aria-labelledby="estrutura-title" class="flex flex-col gap-4">
      <h2 id="estrutura-title" class="text-heading font-extrabold">Estrutura</h2>
      <div class="grid gap-4 md:grid-cols-2">
        <Card>
          {#snippet header()}
            <span class="text-subheading font-extrabold">Card com cabeçalho</span>
            <Badge tone="success">Ativa</Badge>
          {/snippet}
          <p class="text-body text-gray-600">Conteúdo do card com borda e raio padrão.</p>
          {#snippet footer()}
            <Button variant="secondary" size="sm">Cancelar</Button>
            <Button size="sm">Confirmar</Button>
          {/snippet}
        </Card>
        <Card>
          <div class="flex flex-wrap items-center gap-3">
            <Avatar name="Júlia Almeida" size="xs" />
            <Avatar name="Rafael" size="sm" tone="gold" />
            <Avatar name="Ana Souza" size="md" tone="blue" />
            <Avatar name="Bruno" size="lg" tone="steel" />
            <Avatar name="Carla Lima" size="xl" tone="navy" />
          </div>
          <Divider label="ou use" />
          <Divider />
        </Card>
      </div>
      <Card padding="none" class="overflow-hidden">
        <NavRow label="Avisos" icon="bell" />
        <Divider />
        <NavRow label="Privacidade" icon="lock" href={resolve('/(legal)/privacidade')} />
      </Card>
      <div>
        <Button onclick={() => (modalOpen = true)}>Abrir modal</Button>
      </div>
      <Modal title="Crie sua comunidade" bind:open={modalOpen}>
        <TextField label="Nome da comunidade" />
        {#snippet footer()}
          <Button variant="secondary" onclick={() => (modalOpen = false)}>Cancelar</Button>
          <Button onclick={() => (modalOpen = false)}>Criar</Button>
        {/snippet}
      </Modal>
    </section>
  </div>
</main>
