<script lang="ts">
  import { resolve } from '$app/paths';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
  import { timeLabel, type TimelineMessage } from '#lib/chat/timeline.ts';
  import { stableTone, type Tone } from '#lib/tones.ts';

  interface Props {
    message: TimelineMessage;
    authorName: string;
    onRetry?: (ref: string) => void;
    // Name of whoever wrote the quoted message, when it is known.
    replyAuthorName?: string | null;
    onReply?: (eventId: string, label: string) => void;
  }

  let { message, authorName, onRetry, replyAuthorName = null, onReply }: Props = $props();

  const tone = $derived(stableTone(message.authorId));

  const nameColors: Record<Tone, string> = {
    gold: 'text-gold-800',
    blue: 'text-blue-800',
    navy: 'text-navy-800',
    steel: 'text-steel-600'
  };
</script>

<li
  data-testid={message.status === 'sent' ? 'chat-message' : 'chat-pending'}
  data-mine={message.mine}
  class={[
    'flex',
    message.mine ? 'justify-end' : 'justify-start',
    message.firstOfGroup ? 'mt-3.5' : 'mt-1'
  ]}
>
  {#if !message.mine}
    <!-- The avatar appears once per group, like in WhatsApp; the space keeps bubbles aligned. -->
    <div class="mr-3 w-10 shrink-0">
      {#if message.firstOfGroup}
        <!-- Name and avatar lead to the author's profile, where a friend request can be sent.
             The name is the accessible link; the avatar is a mouse shortcut only. -->
        <a
          href={resolve('/perfil/[id]', { id: message.authorId })}
          tabindex="-1"
          aria-hidden="true"
        >
          <Avatar name={authorName} size="sm" {tone} />
        </a>
      {/if}
    </div>
  {/if}

  <div class="flex max-w-[78%] flex-col md:max-w-[65%]">
    <div
      class={[
        'rounded-[18px] px-4 py-2.5',
        message.mine ? 'bg-blue-800 text-white' : 'bg-white text-ink',
        message.firstOfGroup && (message.mine ? 'rounded-tr-[6px]' : 'rounded-tl-[6px]'),
        message.status !== 'sent' && 'opacity-80'
      ]}
    >
      {#if !message.mine && message.firstOfGroup}
        <p class="mb-0.5">
          <a
            href={resolve('/perfil/[id]', { id: message.authorId })}
            class={[
              'text-[15px] font-extrabold underline underline-offset-[3px]',
              nameColors[tone]
            ]}
            title="Ver perfil de {authorName}">{authorName}</a
          >
        </p>
      {/if}

      {#if message.replyTo}
        <blockquote
          data-testid="reply-quote"
          class={[
            'mb-1 rounded-sub border-l-4 px-2.5 py-1 text-meta',
            message.mine
              ? 'border-blue-200 bg-blue-900/40 text-blue-100'
              : 'border-gold-500 bg-surface-1 text-gray-600'
          ]}
        >
          <span class="font-bold">
            {message.replyTo.isProposal ? 'Votação' : (replyAuthorName ?? 'Mensagem')}:
          </span>
          {message.replyTo.text}
        </blockquote>
      {/if}

      <!-- Always as text, never {@html}: this is what blocks XSS. -->
      <p class="text-body break-words whitespace-pre-wrap">{message.content}</p>
      <p
        class={[
          'mt-0.5 flex items-center gap-1 text-meta',
          message.mine ? 'text-blue-200' : 'text-gray-600'
        ]}
      >
        {#if message.status === 'sending'}
          <span>Enviando…</span>
        {:else if message.status === 'failed'}
          <Icon name="alert" size={12} />
          <span>Não enviada</span>
        {:else if message.createdAt}
          <time datetime={message.createdAt.toISOString()}>{timeLabel(message.createdAt)}</time>
        {/if}
      </p>
    </div>

    {#if message.status === 'sent' && onReply}
      <button
        type="button"
        data-testid="reply-to-message"
        class={[
          'mt-0.5 min-h-8 text-meta font-bold text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500',
          message.mine && 'self-end'
        ]}
        onclick={() => onReply(message.key, message.content.slice(0, 80))}
      >
        Responder
      </button>
    {/if}

    {#if message.status === 'failed' && message.ref}
      <button
        type="button"
        class="mt-1 self-end text-meta font-bold text-red-700 underline"
        onclick={() => message.ref && onRetry?.(message.ref)}
      >
        Tentar de novo
      </button>
    {/if}
  </div>
</li>
