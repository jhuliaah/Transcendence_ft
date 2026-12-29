import { describe, expect, it } from 'vitest';
import {
  parseProposalContent,
  parseResultContent,
  parseVoteContent,
  projectProposalContentSchema,
  resultContentSchema,
  voteContentSchema
} from './events';

const rules = {
  quorumPercent: 50,
  approvalPercent: 50,
  votingDays: 7,
  minCommunityShare: 0,
  whoCanVote: 'ALL_MEMBERS',
  minMemberDays: 0,
  text: ''
};

const content = {
  type: 'project',
  projectId: 'p1',
  title: 'Site',
  description: 'Build a site',
  communityShare: 15,
  tasks: [{ title: 'Pages', description: 'd', stack: 'Svelte', capacity: 2, share: 85 }],
  rules,
  closesAt: '2026-12-26T18:00:00.000Z'
};

describe('proposal content', () => {
  it('accepts a complete project proposal', () => {
    expect(parseProposalContent(JSON.stringify(content))).toEqual(content);
  });

  it('rejects rules out of range, such as a 300% quorum', () => {
    const bad = { ...content, rules: { ...rules, quorumPercent: 300 } };

    expect(projectProposalContentSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects an unknown type and a bad deadline', () => {
    expect(projectProposalContentSchema.safeParse({ ...content, type: 'rules' }).success).toBe(
      false
    );
    expect(projectProposalContentSchema.safeParse({ ...content, closesAt: 'soon' }).success).toBe(
      false
    );
  });

  it('throws when the stored text is not valid JSON', () => {
    expect(() => parseProposalContent('not json')).toThrow();
  });
});

describe('vote content', () => {
  it('accepts a Yes with nothing else', () => {
    expect(parseVoteContent('{"choice":"yes"}')).toEqual({ choice: 'yes' });
  });

  it('accepts a No with its objection and comment, and trims the comment', () => {
    expect(
      voteContentSchema.parse({ choice: 'no', objection: 'change', comment: '  Falta o prazo.  ' })
    ).toEqual({ choice: 'no', objection: 'change', comment: 'Falta o prazo.' });
    expect(
      voteContentSchema.safeParse({ choice: 'no', objection: 'veto', comment: 'Não.' }).success
    ).toBe(true);
  });

  it.each([
    ['a No without objection', { choice: 'no', comment: 'x' }],
    ['a No without comment', { choice: 'no', objection: 'change' }],
    ['a No with a blank comment', { choice: 'no', objection: 'change', comment: '   ' }],
    ['a No with an unknown objection', { choice: 'no', objection: 'maybe', comment: 'x' }],
    ['a comment above the limit', { choice: 'no', objection: 'veto', comment: 'a'.repeat(1001) }],
    ['an unknown choice', { choice: 'maybe' }]
  ])('refuses %s', (_name, value) => {
    expect(voteContentSchema.safeParse(value).success).toBe(false);
  });
});

describe('result content', () => {
  const result = {
    outcome: 'APPROVED',
    eligible: 10,
    yes: 6,
    no: 1,
    closedAt: '2026-12-22T14:03:00.000Z'
  };

  it('accepts the three outcomes', () => {
    for (const outcome of ['APPROVED', 'REJECTED', 'EXPIRED']) {
      expect(parseResultContent(JSON.stringify({ ...result, outcome })).outcome).toBe(outcome);
    }
  });

  it('refuses an unknown outcome and negative counts', () => {
    expect(resultContentSchema.safeParse({ ...result, outcome: 'OPEN' }).success).toBe(false);
    expect(resultContentSchema.safeParse({ ...result, yes: -1 }).success).toBe(false);
  });
});
