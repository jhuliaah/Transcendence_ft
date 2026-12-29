<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import Button from '#lib/components/ui/Button.svelte';
  import ArenaBackdrop from './ArenaBackdrop.svelte';

  interface Props {
    // The public communities, drawn between the explanation and the closing section.
    children: Snippet;
  }

  let { children }: Props = $props();

  // An example, and labelled as one on the page: not data of any community.
  const exampleJobs = [
    { name: 'Programar o servidor', due: 'até 20 de janeiro', share: 40, color: 'bg-navy-800' },
    { name: 'Montar as páginas', due: 'até 31 de janeiro', share: 30, color: 'bg-blue-800' },
    { name: 'Desenhar o visual', due: 'até 10 de janeiro', share: 15, color: 'bg-blue-300' },
    { name: 'Parte da comunidade', due: null, share: 15, color: 'bg-gold-500' }
  ];

  const steps = [
    {
      title: 'Criar',
      text: 'Um membro da comunidade escreve o objetivo, separa os trabalhos e define a divisão e os prazos.'
    },
    {
      title: 'Votar',
      text: 'O projeto aparece na conversa. Cada membro vota Sim ou Não. Quem vota Não explica o motivo.'
    },
    {
      title: 'Assumir',
      text: 'Projeto aprovado abre inscrições. Cada pessoa escolhe o trabalho que quer fazer, e quem criou o projeto confirma.'
    },
    {
      title: 'Guardar',
      text: 'O resultado fica no histórico da comunidade, para qualquer membro consultar depois.'
    }
  ];

  const questions = [
    { question: 'O que vamos fazer?', answer: 'Os projetos que o grupo aprovou.' },
    { question: 'Quem faz cada parte?', answer: 'As pessoas aceitas em cada trabalho.' },
    {
      question: 'Quanto fica para a comunidade?',
      answer: 'A parte definida no projeto e aprovada no voto.'
    },
    {
      question: 'O que já decidimos, e por quê?',
      answer: 'O histórico de projetos, resultados e motivos.'
    }
  ];

  const container = 'mx-auto w-full max-w-page px-5 md:px-6';
  const sectionTitle = 'text-[34px] leading-[1.15] font-extrabold tracking-tight text-balance';
</script>

<main>
  <section class="relative overflow-hidden bg-navy-800 text-white">
    <ArenaBackdrop />

    <div
      class={[
        container,
        'relative grid items-center gap-x-16 gap-y-10 py-12 md:py-16 lg:grid-cols-[1fr_390px]'
      ]}
    >
      <div class="flex flex-col items-start gap-5">
        <h1
          class="text-[clamp(34px,4vw,50px)] leading-[1.08] font-extrabold tracking-tight text-balance"
        >
          Sua comunidade decide. A burocracia, a gente resolve.
        </h1>
        <p class="max-w-xl text-[19px] leading-normal text-pretty text-blue-50">
          Um app gratuito em que a ideia vira projeto, o grupo vota e as pessoas assumem o trabalho.
        </p>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Button variant="accent" href={resolve('/cadastro')}>Criar conta</Button>
          <a
            href="#como-funciona"
            class="inline-flex min-h-11 items-center font-bold underline underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Ver como funciona
          </a>
        </div>
      </div>

      <div
        role="group"
        aria-label="Exemplo de projeto em votação"
        class="flex flex-col gap-3.5 rounded-[22px] bg-white p-6 text-ink"
      >
        <p class="text-label font-bold text-gold-800">Projeto em votação (exemplo)</p>
        <p class="text-[22px] leading-tight font-extrabold text-navy-900">Site da cooperativa</p>
        <div class="flex h-3 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div class="w-[45%] bg-green-500"></div>
          <div class="w-[15%] bg-red-700"></div>
        </div>
        <p class="flex flex-wrap justify-between gap-x-4">
          <span>
            <strong class="text-green-700">9 Sim</strong>,
            <strong class="text-red-800">3 Não</strong>
          </span>
          <span class="text-gray-600">12 de 20 votaram</span>
        </p>
      </div>
    </div>
  </section>

  <section
    id="como-funciona"
    aria-labelledby="what-title"
    class={[container, 'grid items-center gap-x-18 gap-y-10 py-14 md:py-18 lg:grid-cols-2']}
  >
    <div class="flex flex-col gap-4.5 text-lg leading-relaxed text-pretty text-slate-body">
      <h2 id="what-title" class={[sectionTitle, 'text-navy-900']}>Para que serve um projeto</h2>
      <p>
        Ele transforma uma ideia solta em um plano que o grupo consegue aprovar. Antes de votar,
        todo mundo vê o que vai ser feito, quais são os trabalhos e como a receita será dividida.
      </p>
      <p>
        Uma parte pode ficar para a própria comunidade. O app registra a divisão combinada, mas não
        faz pagamentos.
      </p>
    </div>

    <div
      role="group"
      aria-label="Exemplo do que há em um projeto"
      class="flex flex-col gap-4.5 rounded-[22px] bg-white p-5 sm:p-7"
    >
      <div>
        <p class="text-label font-bold text-gold-800">O que há em um projeto (exemplo)</p>
        <h3 class="mt-1 text-2xl leading-tight font-extrabold text-navy-900">
          Site da cooperativa
        </h3>
        <p class="mt-1.5 text-slate-body">
          Criar uma página para apresentar a cooperativa e receber contatos.
        </p>
      </div>

      <div class="flex h-4 gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
        {#each exampleJobs as job (job.name)}
          <div class={job.color} style:width="{job.share}%"></div>
        {/each}
      </div>

      <ul>
        {#each exampleJobs as job (job.name)}
          <li class="flex items-center gap-3 border-t border-page py-2.5">
            <span class={['size-3.5 shrink-0 rounded', job.color]} aria-hidden="true"></span>
            <span class="flex min-w-0 flex-wrap items-baseline gap-x-3">
              <strong class="text-navy-900">{job.name}</strong>
              {#if job.due}<span class="text-label text-gray-600">{job.due}</span>{/if}
            </span>
            <strong class="ml-auto font-extrabold text-navy-900">{job.share}%</strong>
          </li>
        {/each}
      </ul>
    </div>
  </section>

  <section aria-labelledby="steps-title" class="bg-white">
    <div class={[container, 'flex flex-col gap-9 py-14 md:py-18']}>
      <h2 id="steps-title" class={[sectionTitle, 'text-navy-900']}>Da ideia ao trabalho feito</h2>

      <ol class="grid gap-9 sm:grid-cols-2 lg:grid-cols-4">
        {#each steps as step, index (step.title)}
          <li class="flex flex-col gap-3">
            <span
              class="step flex h-[54px] w-12 items-center justify-center bg-gold-500 text-xl font-extrabold text-gold-900"
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <h3 class="text-heading font-extrabold text-navy-900">{step.title}</h3>
            <p class="leading-normal text-pretty text-slate-body">{step.text}</p>
          </li>
        {/each}
      </ol>

      <p class="border-t border-page pt-5.5 text-[17px] leading-normal text-pretty text-slate-body">
        <strong class="text-navy-900">E se o grupo disser Não?</strong> O projeto fica registrado como
        cancelado, e os motivos ajudam a criar uma nova versão para outra votação.
      </p>
    </div>
  </section>

  <div class={[container, 'py-16']}>
    {@render children()}
  </div>

  <section aria-labelledby="manage-title" class="bg-navy-900 text-white">
    <div class={[container, 'grid gap-x-18 gap-y-10 py-14 md:py-18 lg:grid-cols-[5fr_7fr]']}>
      <div class="flex flex-col items-start gap-5">
        <h2 id="manage-title" class={sectionTitle}>
          Projeto por projeto, a comunidade se administra
        </h2>
        <p class="text-lg leading-relaxed text-pretty text-blue-50">
          Cada votação responde a uma pergunta de gestão. Juntas, elas mostram como a comunidade
          funciona, sem depender da memória de uma pessoa só.
        </p>
        <Button variant="accent" href={resolve('/cadastro')}>Criar conta</Button>
      </div>

      <dl>
        {#each questions as item (item.question)}
          <div class="flex flex-col gap-1 border-t border-white/25 py-4.5">
            <dt class="text-xl font-extrabold text-gold-300">{item.question}</dt>
            <dd class="text-[17px] leading-normal text-blue-50">{item.answer}</dd>
          </div>
        {/each}
      </dl>
    </div>
  </section>
</main>

<style>
  .step {
    clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  }
</style>
