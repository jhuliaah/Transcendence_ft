import { getPrisma } from '../db';
import { parseProposalContent } from '../../governance/events';
import type { VotePreview } from '../../voting/preview';

const PREVIEW_SELECT = {
  id: true,
  communityId: true,
  closesAt: true,
  community: { select: { name: true } },
  event: { select: { content: true } },
  _count: { select: { voters: true } }
} as const;

type PreviewRow = {
  id: string;
  communityId: string;
  closesAt: Date;
  community: { name: string };
  event: { content: string };
  _count: { voters: number };
};

async function toPreview(row: PreviewRow): Promise<VotePreview | null> {
  let title: string;
  let description: string;

  // Only the server writes the proposal, after checking it. A broken one is left out of the
  // preview instead of breaking the page; the chat still shows it.
  try {
    ({ title, description } = parseProposalContent(row.event.content));
  } catch {
    return null;
  }

  const votes = await getPrisma().vote.count({ where: { proposalId: row.id } });

  return {
    proposalId: row.id,
    communityId: row.communityId,
    communityName: row.community.name,
    title,
    description,
    closesAt: row.closesAt,
    votes,
    eligible: row._count.voters
  };
}

// Home page: the open voting that waits longest for the person's vote (the soonest deadline),
// and how many are waiting in all. Only communities the person is still an active member of.
export async function getPendingVote(
  userId: string,
  now: Date = new Date()
): Promise<{ vote: VotePreview; waiting: number } | null> {
  const where = {
    status: 'OPEN',
    closesAt: { gt: now },
    voters: { some: { userId, vote: { is: null } } },
    community: { deletedAt: null, memberships: { some: { userId, status: 'ACTIVE' } } }
  } as const;

  const prisma = getPrisma();
  const [first, waiting] = await Promise.all([
    prisma.proposal.findFirst({
      where,
      orderBy: [{ closesAt: 'asc' }, { id: 'asc' }],
      select: PREVIEW_SELECT
    }),
    prisma.proposal.count({ where })
  ]);

  if (!first) return null;

  const vote = await toPreview(first);

  return vote ? { vote, waiting } : null;
}

// Public community page, for who is not a member: the voting open now, the soonest deadline
// first. The caller only asks for public communities.
export async function getOpenVotePreview(
  communityId: string,
  now: Date = new Date()
): Promise<VotePreview | null> {
  const first = await getPrisma().proposal.findFirst({
    where: { communityId, status: 'OPEN', closesAt: { gt: now } },
    orderBy: [{ closesAt: 'asc' }, { id: 'asc' }],
    select: PREVIEW_SELECT
  });

  return first ? toPreview(first) : null;
}
