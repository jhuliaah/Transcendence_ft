import { describe, expect, it } from 'vitest';
import { parseProposalContent, projectProposalContentSchema } from './events';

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
