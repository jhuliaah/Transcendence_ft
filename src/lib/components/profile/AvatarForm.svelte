<script lang="ts">
  import { enhance } from '$app/forms';
  import { AVATAR_MESSAGES, AVATAR_TYPES, MAX_AVATAR_BYTES } from '#lib/avatar/rules.ts';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Button from '#lib/components/ui/Button.svelte';

  interface Props {
    name: string;
    src: string | null;
    // Why the server refused the last upload.
    error?: string;
  }

  let { name, src, error }: Props = $props();

  // Warns before sending; the server checks again.
  let sizeError = $state<string>();
  let sending = $state(false);

  const message = $derived(sizeError ?? error);

  function checkSize(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    sizeError = file && file.size > MAX_AVATAR_BYTES ? AVATAR_MESSAGES.too_large : undefined;
  }
</script>

<section class="flex flex-col gap-3" aria-labelledby="avatar-title">
  <h2 id="avatar-title" class="text-label font-bold text-navy-900">Foto de perfil</h2>

  <div class="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
    <Avatar {name} {src} size="xl" />

    <form
      method="POST"
      action="?/avatar"
      enctype="multipart/form-data"
      class="flex w-full min-w-0 flex-col items-start gap-2 sm:flex-1"
      use:enhance={() => {
        sending = true;
        return async ({ update }) => {
          await update();
          sending = false;
        };
      }}
    >
      <label class="sr-only" for="avatar-file">Escolher imagem</label>
      <input
        id="avatar-file"
        type="file"
        name="avatar"
        accept={AVATAR_TYPES.join(',')}
        required
        aria-describedby="avatar-hint"
        aria-invalid={message ? 'true' : undefined}
        class="w-full max-w-full rounded-item border-thin border-field bg-white p-1.5 text-label text-navy-900 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-blue-50 file:px-4 file:font-bold file:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        onchange={checkSize}
      />
      <p id="avatar-hint" class="text-meta text-gray-600">PNG, JPEG ou WebP, até 2 MB.</p>
      {#if message}
        <p role="alert" class="text-meta font-bold text-red-700">{message}</p>
      {/if}
      <Button type="submit" size="sm" disabled={sending || Boolean(sizeError)}>Enviar foto</Button>
    </form>
  </div>

  {#if src}
    <form method="POST" action="?/removeAvatar" use:enhance>
      <Button type="submit" variant="ghost" size="sm">Remover foto</Button>
    </form>
  {/if}
</section>
