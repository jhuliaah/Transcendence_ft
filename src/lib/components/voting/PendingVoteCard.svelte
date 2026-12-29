<script lang="ts">
  import { resolve } from '$app/paths';
  import { closesInLabel } from '#lib/voting/format.ts';
  import type { VotePreview } from '#lib/voting/preview.ts';

  interface Props {
    vote: VotePreview;
    // How many votings wait for the person's vote, this one included.
    waiting: number;
  }

  let { vote, waiting }: Props = $props();

  const now = new Date();
  const others = $derived(waiting - 1);
</script>

<!-- Home page: the voting that waits longest for the person's vote. -->
<section
  aria-labelledby="pending-vote-title"
  data-testid="vote-preview"
  class="flex flex-wrap items-center justify-between gap-x-8 gap-y-4.5 rounded-[22px] bg-navy-900 px-7 py-6 text-white"
>
  <div class="flex min-w-0 flex-[1_1_380px] flex-col gap-1.5 max-sm:basis-full">
    <h2 id="pending-vote-title" class="text-[15px] font-bold text-gold-300">
      Falta o seu voto
      {#if others > 0}
        <span class="font-normal text-blue-200">
          e mais {others === 1 ? '1 votação' : `${others} votações`}
        </span>
      {/if}
    </h2>
    <strong class="text-title font-extrabold break-words">{vote.title}</strong>
    <span class="text-[15px] text-blue-200">
      {vote.communityName}, {closesInLabel(vote.closesAt, now)}
    </span>
  </div>
  <a
    href={resolve('/communities/[id]', { id: vote.communityId })}
    class="inline-flex min-h-[50px] items-center rounded-full bg-gold-500 px-6.5 font-extrabold text-gold-900 hover:bg-gold-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-300"
  >
    Ver e votar
  </a>
</section>
