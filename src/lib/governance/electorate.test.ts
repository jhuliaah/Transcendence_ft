import { describe, expect, it } from 'vitest';
import { addDays, selectVoters, type ElectorateMember } from './electorate';

const NOW = new Date('2026-12-20T12:00:00.000Z');

function member(
  userId: string,
  role: ElectorateMember['role'],
  joinedDaysAgo: number | null
): ElectorateMember {
  return {
    userId,
    role,
    joinedAt: joinedDaysAgo === null ? null : addDays(NOW, -joinedDaysAgo)
  };
}

const members: ElectorateMember[] = [
  member('owner', 'OWNER', 100),
  member('admin', 'ADMIN', 1),
  member('old', 'MEMBER', 30),
  member('new', 'MEMBER', 2),
  member('undated', 'MEMBER', null)
];

describe('selectVoters', () => {
  it('lets every active member vote by default', () => {
    expect(selectVoters(members, { whoCanVote: 'ALL_MEMBERS', minMemberDays: 0 }, NOW)).toEqual([
      'owner',
      'admin',
      'old',
      'new',
      'undated'
    ]);
  });

  it('keeps only OWNER and ADMIN when the rule says ADMINS', () => {
    expect(selectVoters(members, { whoCanVote: 'ADMINS', minMemberDays: 0 }, NOW)).toEqual([
      'owner',
      'admin'
    ]);
  });

  it('requires the minimum time as a member, except for OWNER and ADMIN', () => {
    expect(selectVoters(members, { whoCanVote: 'ALL_MEMBERS', minMemberDays: 7 }, NOW)).toEqual([
      'owner',
      'admin',
      'old'
    ]);
  });

  it('counts the exact day as enough', () => {
    const exact = [member('exact', 'MEMBER', 7)];

    expect(selectVoters(exact, { whoCanVote: 'ALL_MEMBERS', minMemberDays: 7 }, NOW)).toEqual([
      'exact'
    ]);
    expect(selectVoters(exact, { whoCanVote: 'ALL_MEMBERS', minMemberDays: 8 }, NOW)).toEqual([]);
  });

  it('returns nobody for an empty community', () => {
    expect(selectVoters([], { whoCanVote: 'ALL_MEMBERS', minMemberDays: 0 }, NOW)).toEqual([]);
  });
});
