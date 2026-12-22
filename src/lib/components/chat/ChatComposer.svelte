<script lang="ts">
  import { MAX_CONTENT_CHARS } from '#lib/chat/limits.ts';

  interface Props {
    disabled: boolean;
    onSend: (text: string) => boolean;
    // What the message answers, shown above the field until it is sent or dropped.
    replyLabel?: string | null;
    onCancelReply?: () => void;
  }

  let { disabled, onSend, replyLabel = null, onCancelReply }: Props = $props();

  let text = $state('');
  const empty = $derived(text.trim() === '');

  function send() {
    if (disabled || empty) return;
    if (onSend(text)) text = '';
  }

  function onKeydown(event: KeyboardEvent) {
    // Enter sends; Shift+Enter breaks the line.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send();
    }
  }
</script>

{#if replyLabel}
  <div
    data-testid="reply-banner"
    class="flex shrink-0 items-center justify-between gap-3 border-t border-sand bg-surface-1 px-4 py-2 text-label text-gray-600 md:px-7"
  >
    <span class="min-w-0 truncate">Respondendo a: <strong>{replyLabel}</strong></span>
    <button
      type="button"
      class="min-h-11 shrink-0 font-bold text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
      onclick={() => onCancelReply?.()}
    >
      Cancelar resposta
    </button>
  </div>
{/if}

<form
  class="flex items-end shrink-0 gap-3 border-t border-sand bg-white px-4 py-3 md:px-7 md:py-3.5"
  onsubmit={(event) => {
    event.preventDefault();
    send();
  }}
>
  <label for="chat-input" class="sr-only">Mensagem</label>
  <textarea
    id="chat-input"
    rows="1"
    maxlength={MAX_CONTENT_CHARS}
    placeholder="Escreva uma mensagem"
    bind:value={text}
    onkeydown={onKeydown}
    class="field-sizing-content block max-h-36 min-h-12 min-w-0 flex-1 resize-none rounded-sub border-thin border-field bg-white px-4.5 py-[11px] text-body text-ink placeholder:text-gray-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
  ></textarea>
  <button
    type="submit"
    title="Enviar (Enter)"
    disabled={disabled || empty}
    class="min-h-12 shrink-0 rounded-sub bg-navy-900 px-5.5 font-extrabold text-white transition hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
  >
    Enviar
  </button>
</form>
