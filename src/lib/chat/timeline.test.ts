import { describe, expect, it } from 'vitest';
import {
  authorTone,
  buildTimeline,
  dayLabel,
  listTimeLabel,
  type TimelineMessage
} from './timeline';
import type { ChatEvent } from './types';

const ME = 'me';
const NOW = new Date(2026, 11, 18, 15, 0);

function at(day: number, hour: number, minute = 0): string {
  return new Date(2026, 11, day, hour, minute).toISOString();
}

let seq = 0;
function event(authorId: string, createdAt: string, content = 'oi'): ChatEvent {
  seq += 1;
  return { id: `e${seq}`, seq, authorId, kind: 1, tags: [], content, createdAt };
}

function messages(items: ReturnType<typeof buildTimeline>): TimelineMessage[] {
  return items.filter((item): item is TimelineMessage => item.type === 'message');
}

describe('dayLabel', () => {
  it.each([
    [new Date(2026, 11, 18, 0, 5), 'Hoje'],
    [new Date(2026, 11, 17, 23, 59), 'Ontem'],
    [new Date(2026, 11, 12, 10), '12 de dezembro'],
    [new Date(2025, 11, 12, 10), '12 de dezembro de 2025']
  ])('%s -> %s', (date, label) => {
    expect(dayLabel(date, NOW)).toBe(label);
  });
});

describe('listTimeLabel', () => {
  it('shows the time today, "Ontem" yesterday and the date before that', () => {
    expect(listTimeLabel(new Date(2026, 11, 18, 9, 7), NOW)).toBe('09:07');
    expect(listTimeLabel(new Date(2026, 11, 17, 9, 7), NOW)).toBe('Ontem');
    expect(listTimeLabel(new Date(2026, 10, 3, 9, 7), NOW)).toBe('03/11/2026');
  });
});

describe('buildTimeline', () => {
  it('puts a separator before the first message of each day', () => {
    const items = buildTimeline(
      [event('a', at(17, 10)), event('a', at(17, 11)), event('b', at(18, 9))],
      [],
      ME,
      NOW
    );

    expect(items.map((item) => (item.type === 'day' ? item.label : item.content))).toEqual([
      'Ontem',
      'oi',
      'oi',
      'Hoje',
      'oi'
    ]);
  });

  it('groups messages of the same person sent close together', () => {
    const items = messages(
      buildTimeline(
        [
          event('a', at(18, 10, 0)),
          event('a', at(18, 10, 2)),
          event('a', at(18, 10, 4)),
          event('b', at(18, 10, 5)),
          // Same person, but long after: a new group.
          event('b', at(18, 11, 0))
        ],
        [],
        ME,
        NOW
      )
    );

    expect(items.map((item) => [item.firstOfGroup, item.lastOfGroup])).toEqual([
      [true, false],
      [false, false],
      [false, true],
      [true, true],
      [true, true]
    ]);
  });

  it('marks my messages and adds the ones still being sent at the end', () => {
    const items = messages(
      buildTimeline(
        [event(ME, at(18, 14, 59), 'antes')],
        [
          { ref: 'r1', content: 'enviando', status: 'sending' },
          { ref: 'r2', content: 'falhou', status: 'failed' }
        ],
        ME,
        NOW
      )
    );

    expect(items.map((item) => [item.content, item.mine, item.status])).toEqual([
      ['antes', true, 'sent'],
      ['enviando', true, 'sending'],
      ['falhou', true, 'failed']
    ]);
    // Pending messages join the group of my last message.
    expect(items.map((item) => item.firstOfGroup)).toEqual([true, false, false]);
  });

  it('adds a "Hoje" separator for a pending message after older history', () => {
    const items = buildTimeline(
      [event('a', at(17, 10))],
      [{ ref: 'r1', content: 'novo', status: 'sending' }],
      ME,
      NOW
    );

    expect(items.filter((item) => item.type === 'day').map((item) => item.label)).toEqual([
      'Ontem',
      'Hoje'
    ]);
  });
});

describe('authorTone', () => {
  it('always gives the same color to the same person', () => {
    expect(authorTone('user-1')).toBe(authorTone('user-1'));
  });
});
