import {
  EVENT_TAG,
  PROPOSAL_KIND,
  RESULT_KIND,
  parseProposalContent,
  parseResultContent,
  type ProposalContent,
  type ResultContent
} from '../governance/events';
import { REPLY_TAG } from './limits';
import { findTagValue } from './validate';
import type { ChatEvent } from './types';
import type { PendingMessage } from './chat-store.svelte';

// Consecutive messages of the same person closer than this are drawn as one group:
// the name and the avatar appear only once, like in WhatsApp.
export const GROUP_GAP_MS = 5 * 60 * 1000;

// What a reply points at, so the bubble can quote it. `authorId` is null when the replied event
// is older than the history that was loaded.
export type ReplyQuote = {
  id: string;
  authorId: string | null;
  text: string;
  // The reply is to a proposal card, not to a message.
  isProposal: boolean;
};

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
  replyTo: ReplyQuote | null;
  firstOfGroup: boolean;
  lastOfGroup: boolean;
};

// A project sent to a vote. `proposal` is null when the stored content could not be read.
export type TimelineProposal = {
  type: 'proposal';
  key: string;
  eventId: string;
  authorId: string;
  createdAt: Date;
  proposal: ProposalContent | null;
};

// The result of a vote, a notice in the conversation.
export type TimelineResult = {
  type: 'result';
  key: string;
  // The 4110 event this result closes.
  proposalEventId: string | null;
  createdAt: Date;
  result: ResultContent | null;
};

export type TimelineDay = { type: 'day'; key: string; label: string };

export type TimelineItem = TimelineDay | TimelineMessage | TimelineProposal | TimelineResult;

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

const SNIPPET_CHARS = 80;

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();

  return flat.length > SNIPPET_CHARS ? `${flat.slice(0, SNIPPET_CHARS)}…` : flat;
}

function safely<T>(parse: (content: string) => T, content: string): T | null {
  try {
    return parse(content);
  } catch {
    return null;
  }
}

function quoteOf(id: string, byId: ReadonlyMap<string, ChatEvent>): ReplyQuote {
  const target = byId.get(id);

  if (!target) return { id, authorId: null, text: 'Mensagem anterior', isProposal: false };

  if (target.kind === PROPOSAL_KIND) {
    const proposal = safely(parseProposalContent, target.content);

    return {
      id,
      authorId: target.authorId,
      text: proposal ? proposal.title : 'Projeto em votação',
      isProposal: true
    };
  }

  return { id, authorId: target.authorId, text: snippet(target.content), isProposal: false };
}

type Entry =
  | { type: 'message'; message: Omit<TimelineMessage, 'firstOfGroup' | 'lastOfGroup'> }
  | { type: 'proposal'; item: TimelineProposal }
  | { type: 'result'; item: TimelineResult };

function entryDate(entry: Entry, now: Date): Date {
  return entry.type === 'message' ? (entry.message.createdAt ?? now) : entry.item.createdAt;
}

// Turns the confirmed events and the messages still being sent into what the screen draws:
// day separators, messages marked with where each group starts and ends, the cards of the
// proposals and the notices of the results. Votes (kind 4111) are not drawn: the card shows them.
export function buildTimeline(
  events: readonly ChatEvent[],
  pending: readonly PendingMessage[],
  userId: string,
  now: Date
): TimelineItem[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const entries: Entry[] = [];

  for (const event of events) {
    if (event.kind === PROPOSAL_KIND) {
      entries.push({
        type: 'proposal',
        item: {
          type: 'proposal',
          key: event.id,
          eventId: event.id,
          authorId: event.authorId,
          createdAt: new Date(event.createdAt),
          proposal: safely(parseProposalContent, event.content)
        }
      });
    } else if (event.kind === RESULT_KIND) {
      entries.push({
        type: 'result',
        item: {
          type: 'result',
          key: event.id,
          proposalEventId: findTagValue(event.tags, EVENT_TAG) ?? null,
          createdAt: new Date(event.createdAt),
          result: safely(parseResultContent, event.content)
        }
      });
    } else if (event.kind === 1) {
      const replyId = findTagValue(event.tags, REPLY_TAG);

      entries.push({
        type: 'message',
        message: {
          type: 'message',
          key: event.id,
          authorId: event.authorId,
          mine: event.authorId === userId,
          content: event.content,
          createdAt: new Date(event.createdAt),
          status: 'sent',
          replyTo: replyId ? quoteOf(replyId, byId) : null
        }
      });
    }
  }

  // Not confirmed yet: always last, on today's date.
  for (const item of pending) {
    entries.push({
      type: 'message',
      message: {
        type: 'message',
        key: `pending:${item.ref}`,
        authorId: userId,
        mine: true,
        content: item.content,
        createdAt: null,
        status: item.status,
        ref: item.ref,
        replyTo: item.replyTo ? quoteOf(item.replyTo, byId) : null
      }
    });
  }

  const items: TimelineItem[] = [];
  let lastDay: number | null = null;

  entries.forEach((entry, index) => {
    const date = entryDate(entry, now);
    const day = startOfDay(date);

    if (day !== lastDay) {
      items.push({ type: 'day', key: `day:${day}`, label: dayLabel(date, now) });
      lastDay = day;
    }

    if (entry.type !== 'message') {
      items.push(entry.item);
      return;
    }

    // A group is only made of consecutive messages: a card or a notice ends it.
    const previous = entries[index - 1];
    const next = entries[index + 1];

    items.push({
      ...entry.message,
      firstOfGroup:
        !previous ||
        previous.type !== 'message' ||
        !sameGroup(previous.message, entry.message, now),
      lastOfGroup: !next || next.type !== 'message' || !sameGroup(entry.message, next.message, now)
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
