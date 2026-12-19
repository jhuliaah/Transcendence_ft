<script lang="ts">
  import ExampleTag from './ExampleTag.svelte';
  import { exampleVote } from './example.ts';
</script>

<!-- Public community page: the project being voted. Design only, see example.ts. -->
<section
  aria-labelledby="open-vote-title"
  data-testid="vote-preview"
  class="flex flex-col gap-3.5 rounded-[22px] bg-white p-6.5"
>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-gold-800">
    <h2 id="open-vote-title" class="text-[15px] font-bold">Em votação, {exampleVote.closesIn}</h2>
    <ExampleTag />
  </div>
  <strong class="text-2xl font-extrabold text-navy-900">{exampleVote.title}</strong>
  <p class="text-slate-body">{exampleVote.goal}</p>
  <p class="border-t border-sand pt-3.5 text-[15px] text-slate-body">
    {exampleVote.turnout}. Para votar também, participe da comunidade.
  </p>
</section>
