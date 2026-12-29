<script lang="ts">
  import { resolve } from '$app/paths';

  const issuesUrl = 'https://github.com/jhuliaah/Transcendence_ft/issues';
</script>

<svelte:head>
  <title>Política de Privacidade | Arenium</title>
  <meta
    name="description"
    content="Quais dados o Arenium coleta, para que são usados e como exercer seus direitos."
  />
</svelte:head>

<h1>Política de Privacidade</h1>
<p class="updated">Última atualização: 30 de novembro de 2026</p>

<p>
  O Arenium é uma plataforma de comunidades e projetos desenvolvida por estudantes da 42 como
  projeto acadêmico (ft_transcendence). Esta política explica quais dados pessoais tratamos, por
  que, por quanto tempo e como você pode exercer os seus direitos, de acordo com a Lei Geral de
  Proteção de Dados (Lei nº 13.709/2018, LGPD).
</p>

<h2>1. Quem é responsável pelos dados</h2>
<p>
  A equipe de desenvolvimento do Arenium é a responsável pelo tratamento dos dados descritos aqui.
  Como se trata de um projeto acadêmico, sem fins lucrativos, o contato com a equipe é feito pelo
  repositório público do projeto (veja a seção 8).
</p>

<h2>2. Quais dados coletamos</h2>
<ul>
  <li>
    <strong>Dados de conta:</strong> e-mail (obrigatório), nome (opcional) e, se você adicionar, o endereço
    da sua foto de perfil.
  </li>
  <li>
    <strong>Foto de perfil (opcional):</strong> a imagem que você enviar fica guardada no banco de dados
    e é vista por quem está conectado ao Arenium. Envie apenas o que aceita mostrar: o arquivo é guardado
    como veio, inclusive informações que a câmera tenha gravado nele, como o local. Você pode removê-la
    quando quiser em “Editar perfil”.
  </li>
  <li>
    <strong>Status online:</strong> enquanto você está com o Arenium aberto, os seus amigos veem que você
    está online. Esse status não é gravado no banco.
  </li>
  <li>
    <strong>Login com e-mail e senha:</strong> você pode criar uma conta e entrar usando seu e-mail e
    uma senha. Nunca guardamos a senha original; armazenamos apenas o hash gerado com Argon2id, que não
    permite recuperar essa senha.
  </li>
  <li>
    <strong>Sessão:</strong> quando você entra, criamos uma sessão válida por 7 dias. No banco fica apenas
    um hash do token da sessão, a data de expiração e a qual conta ela pertence.
  </li>
  <li>
    <strong>Login com Google (opcional, quando configurado):</strong> se você escolher esse método, recebemos
    do Google o seu e-mail verificado, um identificador único e, quando disponível, o seu nome. Guardamos
    o e-mail e a identificação do provedor para associar a conta. Se o seu perfil ainda não tiver nome,
    o nome recebido pode ser sugerido quando você completar o perfil. Não recebemos nem guardamos a senha
    da sua conta Google.
  </li>
  <li>
    <strong>Atividade em comunidades:</strong> comunidades que você cria, das quais participa ou pede
    para participar, o seu papel em cada uma (proprietário, administrador ou membro), o status da participação,
    os convites que você envia ou recebe e as datas dessas ações.
  </li>
</ul>
<p>
  Não coletamos dados sensíveis (como origem racial, saúde, religião ou opinião política), não
  usamos ferramentas de análise ou publicidade e não rastreamos a sua navegação em outros sites.
</p>

<h2>3. Para que usamos os dados</h2>
<ul>
  <li>Criar e manter a sua conta e permitir que você entre nela com segurança.</li>
  <li>
    Fazer as comunidades funcionarem: mostrar quem participa, aplicar as permissões de cada papel e
    entregar convites e pedidos de participação.
  </li>
  <li>Proteger a plataforma contra acessos indevidos e abusos.</li>
</ul>
<p>
  A base legal é a execução do serviço que você pediu ao criar a conta (art. 7º, V, da LGPD) e, para
  as medidas de segurança, o legítimo interesse em manter a plataforma protegida (art. 7º, IX).
</p>

<h2>4. Cookies</h2>
<p>
  Usamos cookies essenciais. O cookie <code>session</code> mantém você conectado, não pode ser lido
  por scripts da página, expira em até 7 dias e é apagado quando você clica em “Sair”. Durante o
  login com Google, os cookies temporários <code>google_oauth_state</code> e
  <code>google_code_verifier</code> protegem a autenticação e <code>login_return_path</code> guarda
  a página para onde você volta; os três são apagados ao retornar do Google. Se necessário,
  <code>profile_name_hint</code> mantém por até 10 minutos uma sugestão de nome para completar o perfil
  e é apagado após o envio do formulário. Esses cookies não são usados para análise ou publicidade. Ao
  optar pelo Google, o serviço pode aplicar as próprias tecnologias de acordo com as configurações e políticas
  dele.
</p>

<h2>5. Com quem compartilhamos</h2>
<p>
  Não vendemos nem alugamos dados pessoais. Dentro da plataforma, o seu nome e o seu papel ficam
  visíveis para os outros membros das comunidades em que você participa. Os dados ficam no banco
  PostgreSQL do próprio servidor onde o Arenium é executado. Se você escolher entrar com Google, o
  navegador acessa esse serviço para autenticar você, e o Google trata os dados conforme as próprias
  políticas; a aplicação não recebe a sua senha do Google. Fora esse fluxo, só compartilharemos
  dados se uma lei ou uma ordem judicial exigir.
</p>

<h2>6. Por quanto tempo guardamos</h2>
<ul>
  <li>Dados de conta e de atividade em comunidades: enquanto a sua conta existir.</li>
  <li>Sessões: até expirarem (7 dias) ou até você sair, o que vier primeiro.</li>
  <li>Convites: guardados com a sua data de expiração e o status final, como histórico.</li>
</ul>
<p>
  Quando a conta é excluída, removemos os dados pessoais dela. Registros de comunidades que dependem
  de outros membros podem ser mantidos sem identificar você.
</p>

<h2>7. Seus direitos</h2>
<p>Pela LGPD (art. 18), você pode pedir a qualquer momento:</p>
<ul>
  <li>confirmação de que tratamos os seus dados e acesso a eles;</li>
  <li>correção de dados incompletos, inexatos ou desatualizados;</li>
  <li>uma cópia dos seus dados em formato legível;</li>
  <li>a exclusão da sua conta e dos seus dados pessoais;</li>
  <li>informações sobre com quem compartilhamos os dados.</li>
</ul>
<p>Você também pode registrar uma reclamação na Autoridade Nacional de Proteção de Dados (ANPD).</p>

<h2>8. Como falar com a equipe</h2>
<p>
  Abra uma issue no
  <a href={issuesUrl} rel="external noopener noreferrer" target="_blank">
    repositório do Arenium no GitHub
  </a>
  com o título “Privacidade” e descreva o seu pedido.
  <strong>Não coloque dados pessoais na issue</strong>, porque ela é pública: escreva apenas o que
  você precisa (por exemplo, “quero excluir a minha conta”). A equipe responde pela própria issue e
  combina com você uma forma segura de confirmar que a conta é sua.
</p>
<p>
  Enquanto não houver um botão de exclusão na plataforma, a exclusão de conta é feita por esse
  pedido.
</p>

<h2>9. Segurança</h2>
<p>
  Usamos senhas com hash Argon2, tokens de sessão aleatórios guardados apenas como hash e cookie de
  sessão inacessível a scripts. Nenhum sistema é totalmente seguro: se acontecer um incidente que
  afete os seus dados, avisaremos pelo repositório do projeto.
</p>

<h2>10. Mudanças nesta política</h2>
<p>
  Esta política acompanha o que o Arenium realmente faz. Quando adicionarmos novos dados ou
  funcionalidades, atualizaremos este texto e a data no topo da página. Veja também os
  <a href={resolve('/(legal)/termos')}>Termos de Serviço</a>.
</p>
