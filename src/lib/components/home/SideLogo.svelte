<script lang="ts">
  import logo from '#lib/assets/arenium_logo_large.png';
</script>

<!-- Decorative. Lazy, so windows too narrow to show it do not download it. -->
<img
  src={logo}
  alt=""
  width="496"
  height="570"
  loading="lazy"
  class="side-logo"
  data-testid="side-logo"
/>

<style>
  .side-logo {
    display: none;
  }

  /* Below this width the margin is too narrow and the logo would cover the content. */
  @media (min-width: 1560px) {
    .side-logo {
      --margin: calc((100vw - var(--container-page)) / 2);

      display: block;
      position: absolute;
      z-index: 10;
      /* 64px of header + 32px. It scrolls away with the page. */
      top: 96px;
      left: calc(var(--margin) / 2);
      transform: translateX(-50%);
      width: min(260px, calc(var(--margin) - 48px));
      height: auto;
      pointer-events: none;
      /* A light outline: without it, the navy border vanishes over the navy sections. */
      filter: drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff);
    }
  }
</style>
