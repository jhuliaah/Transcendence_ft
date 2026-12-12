<script lang="ts">
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();
</script>

<!--
  Layout compartilhado por /privacidade e /termos.
  A pasta (legal) é um grupo de rotas: os parênteses não entram na URL.
-->
<main class="bg-page px-5 py-10 md:px-6 md:py-14">
  <article
    class="legal mx-auto max-w-3xl rounded-2xl border border-line bg-white p-6 text-ink md:p-10"
  >
    {@render children()}
  </article>
</main>

<style>
  .legal :global(h1) {
    font-size: 1.875rem;
    line-height: 1.2;
    font-weight: 800;
    color: var(--color-navy-900);
  }

  .legal :global(h2) {
    margin-top: 2rem;
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--color-navy-900);
  }

  .legal :global(p),
  .legal :global(ul) {
    margin-top: 0.75rem;
    line-height: 1.65;
  }

  .legal :global(ul) {
    padding-left: 1.25rem;
    list-style: disc;
  }

  .legal :global(li + li) {
    margin-top: 0.375rem;
  }

  .legal :global(a) {
    color: var(--color-blue-800);
    text-decoration: underline;
  }

  .legal :global(.updated) {
    margin-top: 0.5rem;
    font-size: 0.875rem;
    color: var(--color-gray-600);
  }
</style>
