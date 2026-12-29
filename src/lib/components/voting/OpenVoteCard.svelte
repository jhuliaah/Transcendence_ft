<script lang="ts">
  import { closesInLabel, turnoutLabel } from '#lib/voting/format.ts';
  import type { VotePreview } from '#lib/voting/preview.ts';

  interface Props {
    vote: VotePreview;
  }

  let { vote }: Props = $props();

  const now = new Date();
</script>

<!-- Public community page: the voting open now. Voting itself happens in the chat, for members. -->
<section
  aria-labelledby="open-vote-title"
  data-testid="vote-preview"
  class="flex flex-col gap-3.5 rounded-[22px] bg-white p-6.5"
>
  <h2 id="open-vote-title" class="text-[15px] font-bold text-gold-800">
    Em votação, {closesInLabel(vote.closesAt, now)}
  </h2>
  <strong class="text-2xl font-extrabold break-words text-navy-900">{vote.title}</strong>
  {#if vote.description}
    <p class="line-clamp-4 break-words text-slate-body">{vote.description}</p>
  {/if}
  <p class="border-t border-sand pt-3.5 text-[15px] text-slate-body">
    {turnoutLabel(vote.votes, vote.eligible)}. Para votar também, participe da comunidade.
  </p>
</section>
