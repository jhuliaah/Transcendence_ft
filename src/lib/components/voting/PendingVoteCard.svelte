<script lang="ts">
  import ExampleTag from './ExampleTag.svelte';
  import { exampleVote } from './example.ts';
</script>

<!-- Home page: the project still waiting for the person's vote. Design only, see example.ts. -->
<section
  aria-labelledby="pending-vote-title"
  data-testid="vote-preview"
  class="flex flex-wrap items-center justify-between gap-x-8 gap-y-4.5 rounded-[22px] bg-navy-900 px-7 py-6 text-white"
>
  <div class="flex min-w-0 flex-[1_1_380px] flex-col gap-1.5 max-sm:basis-full">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-gold-300">
      <h2 id="pending-vote-title" class="text-[15px] font-bold">Falta o seu voto</h2>
      <ExampleTag />
    </div>
    <strong class="text-title font-extrabold">{exampleVote.title}</strong>
    <span class="text-[15px] text-blue-200">{exampleVote.community}, {exampleVote.closesIn}</span>
  </div>
  <span
    class="inline-flex min-h-[50px] cursor-default items-center rounded-full bg-gold-500 px-6.5 font-extrabold text-gold-900 select-none"
  >
    Ver e votar
  </span>
</section>
