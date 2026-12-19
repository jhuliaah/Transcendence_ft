<script lang="ts">
  import ExampleTag from './ExampleTag.svelte';
  import { exampleVote } from './example.ts';

  const choice =
    'inline-flex min-h-[46px] min-w-26 cursor-default items-center justify-center rounded-sub border-2 bg-white px-5.5 font-extrabold select-none';
</script>

<!-- Conversation: the vote fixed above the messages. Design only, see example.ts. -->
<section
  aria-label="Projeto em votação"
  data-testid="vote-preview"
  class="flex shrink-0 flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-gold-200 bg-gold-50 px-4 py-3 md:px-7 md:py-4.5"
>
  <div class="flex min-w-0 flex-[1_1_300px] flex-col gap-0.5">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-gold-800">
      <span class="text-label font-bold">Em votação, {exampleVote.closesIn}</span>
      <ExampleTag />
    </div>
    <div class="flex flex-wrap items-baseline gap-x-4">
      <strong class="text-heading font-extrabold text-navy-900">{exampleVote.title}</strong>
      <span
        class="cursor-default text-[15px] font-bold text-blue-800 underline underline-offset-[3px] select-none"
      >
        Ler o projeto
      </span>
    </div>
    <span class="text-[15px] text-slate-body">{exampleVote.turnout}. Falta o seu voto.</span>
  </div>
  <div class="flex gap-2.5">
    <span class={[choice, 'border-green-700 text-green-700']}>Sim</span>
    <span class={[choice, 'border-red-800 text-red-800']}>Não</span>
  </div>
</section>
