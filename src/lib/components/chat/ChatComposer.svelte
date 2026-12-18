<script lang="ts">
  import Icon from '#lib/components/ui/Icon.svelte';
  import { MAX_CONTENT_CHARS } from '#lib/chat/limits.ts';

  interface Props {
    disabled: boolean;
    onSend: (text: string) => boolean;
  }

  let { disabled, onSend }: Props = $props();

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

<form
  class="flex items-end gap-2 border-t border-line bg-surface-2 px-3 py-2.5 md:px-4"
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
    placeholder="Digite uma mensagem"
    bind:value={text}
    onkeydown={onKeydown}
    class="field-sizing-content block max-h-36 min-h-11 flex-1 resize-none rounded-[22px] border-thin border-transparent bg-white px-4 py-2.5 text-body text-ink placeholder:text-gray-500 focus:border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
  ></textarea>
  <button
    type="submit"
    aria-label="Enviar"
    title="Enviar (Enter)"
    disabled={disabled || empty}
    class="flex size-11 shrink-0 items-center justify-center rounded-full bg-blue-800 text-white transition hover:bg-navy-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:bg-gray-400"
  >
    <Icon name="send" size={20} />
  </button>
</form>
