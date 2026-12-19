<script lang="ts">
  import { resolve } from '$app/paths';
  import Avatar from '#lib/components/ui/Avatar.svelte';
  import Icon from '#lib/components/ui/Icon.svelte';
  import {
    authorTone,
    timeLabel,
    type AuthorTone,
    type TimelineMessage
  } from '#lib/chat/timeline.ts';

  interface Props {
    message: TimelineMessage;
    authorName: string;
    onRetry?: (ref: string) => void;
  }

  let { message, authorName, onRetry }: Props = $props();

  const tone = $derived(authorTone(message.authorId));

  const nameColors: Record<AuthorTone, string> = {
    blue: 'text-blue-500',
    green: 'text-green-500',
    gold: 'text-gold-700',
    red: 'text-red-700',
    navy: 'text-navy-800'
  };
</script>

<li
  data-testid={message.status === 'sent' ? 'chat-message' : 'chat-pending'}
  data-mine={message.mine}
  class={[
    'flex',
    message.mine ? 'justify-end' : 'justify-start',
    message.firstOfGroup ? 'mt-2.5' : 'mt-0.5'
  ]}
>
  {#if !message.mine}
    <!-- The avatar appears once per group, like in WhatsApp; the space keeps bubbles aligned. -->
    <div class="mr-2 w-[34px] shrink-0">
      {#if message.firstOfGroup}
        <!-- Name and avatar lead to the author's profile, where a friend request can be sent.
             The name is the accessible link; the avatar is a mouse shortcut only. -->
        <a
          href={resolve('/perfil/[id]', { id: message.authorId })}
          tabindex="-1"
          aria-hidden="true"
        >
          <Avatar name={authorName} size="xs" {tone} />
        </a>
      {/if}
    </div>
  {/if}

  <div class="flex max-w-[78%] flex-col md:max-w-[65%]">
    <div
      class={[
        'rounded-[14px] px-3 pt-1.5 pb-1.5 shadow-[0_1px_0.5px_rgb(0_26_50/0.13)]',
        message.mine ? 'bg-blue-800 text-white' : 'bg-white text-ink',
        message.firstOfGroup && (message.mine ? 'rounded-tr-[4px]' : 'rounded-tl-[4px]'),
        message.status !== 'sent' && 'opacity-80'
      ]}
    >
      {#if !message.mine && message.firstOfGroup}
        <p class="mb-0.5">
          <a
            href={resolve('/perfil/[id]', { id: message.authorId })}
            class={['text-label font-extrabold hover:underline', nameColors[tone]]}
            title="Ver perfil de {authorName}">{authorName}</a
          >
        </p>
      {/if}

      <!-- Always as text, never {@html}: this is what blocks XSS. -->
      <p class="text-body break-words whitespace-pre-wrap">
        {message.content}<span
          class={[
            'relative top-[5px] float-right ml-3 inline-flex items-center gap-1 text-micro select-none',
            message.mine ? 'text-blue-200' : 'text-gray-500'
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
        </span>
      </p>
    </div>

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
