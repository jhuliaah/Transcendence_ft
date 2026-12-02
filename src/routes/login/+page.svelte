<script lang="ts">
  import { resolve } from '$app/paths';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

<svelte:head>
  <title>Login</title>
  <meta name="description" content="Sign in to your account." />
</svelte:head>

<main class="mx-auto max-w-md p-6">
  <h1 class="mb-6 text-3xl font-bold">Login</h1>

  {#if form?.message}
    <div class="mb-4 rounded border border-red-500 p-3 text-red-700" role="alert">
      {form.message}
    </div>
  {:else if data.oauthError}
    <div class="mb-4 rounded border border-red-500 p-3 text-red-700" role="alert">
      {data.oauthError}
    </div>
  {/if}

  <form method="POST" class="space-y-4">
    <div>
      <label for="email" class="mb-1 block font-medium"> Email </label>

      <input
        id="email"
        name="email"
        type="email"
        autocomplete="email"
        required
        maxlength="254"
        value={form?.values?.email ?? ''}
        class="w-full rounded border p-2"
      />
    </div>

    <div>
      <label for="password" class="mb-1 block font-medium"> Password </label>

      <input
        id="password"
        name="password"
        type="password"
        autocomplete="current-password"
        required
        class="w-full rounded border p-2"
      />
    </div>

    <button
      type="submit"
      class="w-full rounded bg-blue-600 p-3 font-medium text-white hover:bg-blue-700"
    >
      Sign in
    </button>
  </form>

  {#if data.googleEnabled}
    <div class="my-4 flex items-center gap-3 text-sm text-gray-500" aria-hidden="true">
      <span class="h-px flex-1 bg-line"></span>
      or
      <span class="h-px flex-1 bg-line"></span>
    </div>

    <!-- Botão oficial do Google (configurador das Sign in with Google Branding Guidelines).
         É um link comum, e não fetch: o navegador precisa sair do site e ir para o Google. -->
    <a href={resolve('/login/google')} data-sveltekit-reload class="gsi-material-button">
      <div class="gsi-material-button-state"></div>
      <div class="gsi-material-button-content-wrapper">
        <div class="gsi-material-button-icon" aria-hidden="true">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            style="display: block;"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            ></path>
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            ></path>
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            ></path>
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            ></path>
            <path fill="none" d="M0 0h48v48H0z"></path>
          </svg>
        </div>
        <span class="gsi-material-button-contents">Sign in with Google</span>
      </div>
    </a>
  {/if}

  <p class="mt-4 text-sm">
    Don't have an account?
    <a href={resolve('/cadastro')} class="text-blue-600 underline"> Create one </a>
  </p>
</main>

<style>
  /* Estilo oficial do botão "Sign in with Google" (Google Branding Guidelines),
     adaptado para um link de largura total. */
  .gsi-material-button {
    user-select: none;
    appearance: none;
    background-color: white;
    background-image: none;
    border: 1px solid #747775;
    border-radius: 4px;
    box-sizing: border-box;
    color: #1f1f1f;
    cursor: pointer;
    display: block;
    font-family: 'Roboto', arial, sans-serif;
    font-size: 14px;
    height: 40px;
    letter-spacing: 0.25px;
    outline: none;
    overflow: hidden;
    padding: 0 12px;
    position: relative;
    text-align: center;
    text-decoration: none;
    transition:
      background-color 0.218s,
      border-color 0.218s,
      box-shadow 0.218s;
    white-space: nowrap;
    width: 100%;
  }

  .gsi-material-button .gsi-material-button-icon {
    height: 20px;
    margin-right: 10px;
    min-width: 20px;
    width: 20px;
  }

  .gsi-material-button .gsi-material-button-content-wrapper {
    align-items: center;
    display: flex;
    flex-direction: row;
    flex-wrap: nowrap;
    height: 100%;
    justify-content: space-between;
    position: relative;
    width: 100%;
  }

  .gsi-material-button .gsi-material-button-contents {
    flex-grow: 1;
    font-family: 'Roboto', arial, sans-serif;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: top;
  }

  .gsi-material-button .gsi-material-button-state {
    transition: opacity 0.218s;
    bottom: 0;
    left: 0;
    opacity: 0;
    position: absolute;
    right: 0;
    top: 0;
  }

  .gsi-material-button:active .gsi-material-button-state,
  .gsi-material-button:focus .gsi-material-button-state {
    background-color: #303030;
    opacity: 12%;
  }

  .gsi-material-button:hover {
    box-shadow:
      0 1px 2px 0 rgba(60, 64, 67, 0.3),
      0 1px 3px 1px rgba(60, 64, 67, 0.15);
  }

  .gsi-material-button:hover .gsi-material-button-state {
    background-color: #303030;
    opacity: 8%;
  }

  /* Acessibilidade: contorno visível ao navegar pelo teclado. */
  .gsi-material-button:focus-visible {
    outline: 2px solid #1a73e8;
    outline-offset: 2px;
  }
</style>
