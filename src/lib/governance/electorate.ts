// Who may vote when a voting opens. Pure: the caller reads the members, this decides.

export type ElectorateRules = {
  whoCanVote: 'ALL_MEMBERS' | 'ADMINS';
  minMemberDays: number;
};

export type ElectorateMember = {
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  // When the membership became active. Null for old rows without a date.
  joinedAt: Date | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The ids of the members who may vote, from the ACTIVE members of the community.
 *
 * - `ADMINS`: only OWNER and ADMIN.
 * - `minMemberDays`: a MEMBER needs to have joined at least that many days ago. OWNER and
 *   ADMIN always qualify (to be confirmed with the product owner).
 *
 * The list is frozen when the voting opens: members who join later do not vote, and members
 * who leave later stay in it.
 */
export function selectVoters(
  members: readonly ElectorateMember[],
  rules: ElectorateRules,
  now: Date
): string[] {
  const limit = now.getTime() - rules.minMemberDays * DAY_MS;

  return members
    .filter((member) => {
      const isAdmin = member.role === 'OWNER' || member.role === 'ADMIN';

      if (isAdmin) return true;
      if (rules.whoCanVote === 'ADMINS') return false;
      if (rules.minMemberDays === 0) return true;

      // Without a date we cannot prove the minimum time, so the member does not qualify.
      return member.joinedAt !== null && member.joinedAt.getTime() <= limit;
    })
    .map((member) => member.userId);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
