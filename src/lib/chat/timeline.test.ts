import { describe, expect, it } from 'vitest';
import { buildTimeline, dayLabel, listTimeLabel, type TimelineMessage } from './timeline';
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

    expect(
      items.map((item) =>
        item.type === 'day' ? item.label : item.type === 'message' ? item.content : item.type
      )
    ).toEqual(['Ontem', 'oi', 'oi', 'Hoje', 'oi']);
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

describe('buildTimeline with governance events', () => {
  const proposalContent = JSON.stringify({
    type: 'project',
    projectId: 'p1',
    title: 'Site da cooperativa',
    description: 'Descrição',
    communityShare: 10,
    tasks: [],
    rules: {
      quorumPercent: 50,
      approvalPercent: 50,
      votingDays: 7,
      minCommunityShare: 0,
      whoCanVote: 'ALL_MEMBERS',
      minMemberDays: 0,
      text: ''
    },
    closesAt: '2026-12-25T10:00:00.000Z'
  });

  function governance(kind: number, content: string, tags: string[][] = []): ChatEvent {
    seq += 1;
    return {
      id: `g${seq}`,
      seq,
      authorId: 'arenium',
      kind,
      tags,
      content,
      createdAt: at(18, 10)
    };
  }

  it('draws a proposal as a card and a result as a notice, and hides votes', () => {
    const proposal = governance(4110, proposalContent);
    const vote = governance(4111, '{"choice":"yes"}', [['e', proposal.id]]);
    const result = governance(
      4112,
      JSON.stringify({
        outcome: 'APPROVED',
        eligible: 3,
        yes: 2,
        no: 0,
        closedAt: '2026-12-18T10:00:00.000Z'
      }),
      [['e', proposal.id]]
    );

    const items = buildTimeline([proposal, vote, result], [], ME, NOW);
    const types = items.map((item) => item.type);

    expect(types).toEqual(['day', 'proposal', 'result']);

    const card = items[1];
    expect(card.type === 'proposal' && card.proposal?.title).toBe('Site da cooperativa');
    const notice = items[2];
    expect(notice.type === 'result' && notice.proposalEventId).toBe(proposal.id);
  });

  it('keeps an unreadable proposal as a card without content', () => {
    const items = buildTimeline([governance(4110, 'not json')], [], ME, NOW);

    expect(items[1]).toMatchObject({ type: 'proposal', proposal: null });
  });

  it('ends a group of messages when a card comes in between', () => {
    const items = buildTimeline(
      [event('a', at(18, 9)), governance(4110, proposalContent), event('a', at(18, 11))],
      [],
      ME,
      NOW
    );

    const texts = messages(items);
    expect(texts.map((message) => message.firstOfGroup)).toEqual([true, true]);
    expect(texts.map((message) => message.lastOfGroup)).toEqual([true, true]);
  });

  it('quotes the message a reply points at, and the proposal when it is the target', () => {
    const original = event('a', at(18, 9), 'Alguém viu o prazo?');
    const proposal = governance(4110, proposalContent);
    seq += 1;
    const answer: ChatEvent = {
      id: `r${seq}`,
      seq,
      authorId: 'b',
      kind: 1,
      tags: [['e', original.id]],
      content: 'Sim, é dia 25.',
      createdAt: at(18, 12)
    };
    seq += 1;
    const aboutProposal: ChatEvent = { ...answer, id: `r${seq}`, seq, tags: [['e', proposal.id]] };

    const sent = messages(buildTimeline([original, proposal, answer, aboutProposal], [], ME, NOW));
    expect(sent[1].replyTo).toMatchObject({ authorId: 'a', text: 'Alguém viu o prazo?' });
    expect(sent[2].replyTo).toMatchObject({ isProposal: true, text: 'Site da cooperativa' });
    expect(sent[0].replyTo).toBeNull();
  });
});
