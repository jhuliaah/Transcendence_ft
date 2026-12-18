import type { ChatEvent } from './types';
import type { PendingMessage } from './chat-store.svelte';

// Consecutive messages of the same person closer than this are drawn as one group:
// the name and the avatar appear only once, like in WhatsApp.
export const GROUP_GAP_MS = 5 * 60 * 1000;

export type TimelineMessage = {
  type: 'message';
  key: string;
  authorId: string;
  mine: boolean;
  content: string;
  // Null while the message was not confirmed by the server.
  createdAt: Date | null;
  status: 'sent' | 'sending' | 'failed';
  ref?: string;
  firstOfGroup: boolean;
  lastOfGroup: boolean;
};

export type TimelineDay = { type: 'day'; key: string; label: string };

export type TimelineItem = TimelineDay | TimelineMessage;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const fullDate = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric'
});
const dayAndMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const shortDate = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
});
const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

// "Hoje", "Ontem", "12 de dezembro" (this year) or "12 de dezembro de 2025".
export function dayLabel(date: Date, now: Date): string {
  const days = Math.round((startOfDay(now) - startOfDay(date)) / ONE_DAY_MS);

  if (days === 0) return 'Hoje';
  if (days === 1) return 'Ontem';
  if (date.getFullYear() === now.getFullYear()) return dayAndMonth.format(date);
  return fullDate.format(date);
}

export function timeLabel(date: Date): string {
  return clock.format(date);
}

// For the conversation list: the time today, "Ontem", or the date.
export function listTimeLabel(date: Date, now: Date): string {
  const days = Math.round((startOfDay(now) - startOfDay(date)) / ONE_DAY_MS);

  if (days === 0) return clock.format(date);
  if (days === 1) return 'Ontem';
  return shortDate.format(date);
}

// Turns the confirmed events and the messages still being sent into what the screen draws:
// day separators and messages marked with where each group starts and ends.
export function buildTimeline(
  events: readonly ChatEvent[],
  pending: readonly PendingMessage[],
  userId: string,
  now: Date
): TimelineItem[] {
  const messages: Omit<TimelineMessage, 'firstOfGroup' | 'lastOfGroup'>[] = [
    ...events.map((event) => ({
      type: 'message' as const,
      key: event.id,
      authorId: event.authorId,
      mine: event.authorId === userId,
      content: event.content,
      createdAt: new Date(event.createdAt),
      status: 'sent' as const
    })),
    // Not confirmed yet: always last, on today's date.
    ...pending.map((item) => ({
      type: 'message' as const,
      key: `pending:${item.ref}`,
      authorId: userId,
      mine: true,
      content: item.content,
      createdAt: null,
      status: item.status,
      ref: item.ref
    }))
  ];

  const items: TimelineItem[] = [];
  let lastDay: number | null = null;

  messages.forEach((message, index) => {
    const date = message.createdAt ?? now;
    const day = startOfDay(date);

    if (day !== lastDay) {
      items.push({ type: 'day', key: `day:${day}`, label: dayLabel(date, now) });
      lastDay = day;
    }

    const previous = messages[index - 1];
    const next = messages[index + 1];

    items.push({
      ...message,
      firstOfGroup: !previous || !sameGroup(previous, message, now),
      lastOfGroup: !next || !sameGroup(message, next, now)
    });
  });

  return items;
}

function sameGroup(
  a: { authorId: string; createdAt: Date | null },
  b: { authorId: string; createdAt: Date | null },
  now: Date
): boolean {
  const aTime = a.createdAt ?? now;
  const bTime = b.createdAt ?? now;

  return (
    a.authorId === b.authorId &&
    startOfDay(aTime) === startOfDay(bTime) &&
    Math.abs(bTime.getTime() - aTime.getTime()) <= GROUP_GAP_MS
  );
}

// A stable color per person, so the same author always looks the same.
export const AUTHOR_TONES = ['blue', 'green', 'gold', 'red', 'navy'] as const;
export type AuthorTone = (typeof AUTHOR_TONES)[number];

export function authorTone(id: string): AuthorTone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AUTHOR_TONES[hash % AUTHOR_TONES.length];
}
