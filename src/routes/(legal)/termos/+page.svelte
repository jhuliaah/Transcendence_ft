<script lang="ts">
  import { resolve } from '$app/paths';

  const repoUrl = 'https://github.com/jhuliaah/Transcendence_ft';
</script>

<svelte:head>
  <title>Termos de Serviço | Arenium</title>
  <meta name="description" content="Regras de uso do Arenium." />
</svelte:head>

<h1>Termos de Serviço</h1>
<p class="updated">Última atualização: 30 de novembro de 2026</p>

<p>
  Estes termos valem para quem usa o Arenium, uma plataforma de comunidades e projetos desenvolvida
  por estudantes da 42 como projeto acadêmico (ft_transcendence). Ao criar uma conta ou usar a
  plataforma, você concorda com eles.
</p>

<h2>1. O que é o Arenium</h2>
<p>
  O Arenium permite criar comunidades, convidar pessoas, pedir para participar de comunidades e
  organizar projetos em grupo. É um projeto educacional, gratuito e sem fins lucrativos.
</p>

<h2>2. Sua conta</h2>
<ul>
  <li>Você precisa ter pelo menos 18 anos para criar uma conta.</li>
  <li>As informações que você fornece devem ser verdadeiras, e o e-mail deve ser seu.</li>
  <li>
    Você é responsável por manter a sua senha em segredo e pelo que acontecer na sua conta. Se
    suspeitar de uso indevido, troque a senha e avise a equipe.
  </li>
  <li>Cada pessoa deve ter apenas uma conta.</li>
</ul>

<h2>3. Comunidades</h2>
<ul>
  <li>
    Quem cria uma comunidade é o proprietário dela e define a visibilidade (pública ou privada) e a
    forma de entrada (aberta ou com aprovação).
  </li>
  <li>
    Proprietários e administradores podem convidar, aceitar ou recusar pessoas e remover membros,
    conforme as permissões de cada papel.
  </li>
  <li>
    Quem administra uma comunidade é responsável por usar essas permissões de forma justa e pelas
    regras próprias que definir para o grupo.
  </li>
  <li>
    O que você publica numa comunidade fica visível para os outros membros dela. Em comunidades
    públicas, as informações básicas da comunidade podem ser vistas por qualquer pessoa.
  </li>
</ul>

<h2>4. O que não é permitido</h2>
<ul>
  <li>Assediar, ameaçar, discriminar ou expor outras pessoas.</li>
  <li>Publicar conteúdo ilegal ou que viole direitos de terceiros.</li>
  <li>Se passar por outra pessoa ou criar contas falsas.</li>
  <li>Enviar spam ou convites em massa para quem não pediu.</li>
  <li>
    Tentar acessar contas, comunidades ou dados sem autorização, ou atrapalhar o funcionamento da
    plataforma.
  </li>
</ul>
<p>A equipe pode suspender ou excluir contas e comunidades que descumprirem estes termos.</p>

<h2>5. Seu conteúdo</h2>
<p>
  O que você cria no Arenium continua sendo seu. Você nos autoriza apenas a guardar e exibir esse
  conteúdo dentro da plataforma, para que ela funcione. O tratamento dos seus dados pessoais está
  descrito na <a href={resolve('/(legal)/privacidade')}>Política de Privacidade</a>.
</p>

<h2>6. Código aberto</h2>
<p>
  O código do Arenium é aberto e está disponível no
  <a href={repoUrl} rel="external noopener noreferrer" target="_blank">GitHub</a>, sob a licença GNU
  Affero General Public License v3.0 (AGPL-3.0). Quem modificar o código e colocá-lo no ar deve
  disponibilizar o código completo dessa versão aos seus usuários, sob a mesma licença.
</p>

<h2>7. Sem garantias</h2>
<p>
  Por ser um projeto acadêmico, o Arenium é oferecido “no estado em que se encontra”. Ele pode ficar
  fora do ar, mudar ou ser encerrado a qualquer momento, e dados podem ser perdidos. Não use a
  plataforma para guardar informações que você não possa perder. Na medida permitida pela lei, a
  equipe não se responsabiliza por danos causados pelo uso da plataforma ou por conteúdo publicado
  por outros usuários.
</p>

<h2>8. Encerrar a conta</h2>
<p>
  Você pode deixar de usar o Arenium quando quiser e pedir a exclusão da sua conta, como explicado
  na <a href={resolve('/(legal)/privacidade')}>Política de Privacidade</a>.
</p>

<h2>9. Mudanças nestes termos</h2>
<p>
  Podemos atualizar estes termos quando a plataforma mudar. A data no topo da página mostra a versão
  em vigor. Continuar usando o Arenium depois de uma mudança significa aceitar a nova versão.
</p>

<h2>10. Lei aplicável</h2>
<p>Estes termos seguem as leis da República Federativa do Brasil.</p>
