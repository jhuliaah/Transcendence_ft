import {
  EVENT_TAG,
  parseProposalContent,
  RESULT_KIND,
  rulesSnapshotSchema,
  VOTE_KIND,
  voteContentSchema,
  type ResultContent
} from '../../governance/events';
import { requiredVotes, tally, type VotingOutcome } from '../../voting/result';
import type { ProposalView } from '../../voting/view';
import { getPrisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { ARENIUM_USER_ID } from '../system-user';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { applyProjectResult } from './project';
import { applyRulesResult } from './rules-proposal';
import { notifyMembers, notifyUsers } from './activity-notification';

// What a caller needs to tell the people who have the chat open: every event written.
export type WrittenEvent = {
  id: string;
  seq: number;
  authorId: string;
  kind: number;
  tags: Prisma.JsonValue;
  content: string;
  createdAt: Date;
};

export type CastVoteResult =
  | { success: true; events: WrittenEvent[]; closed: VotingOutcome | null }
  | {
      success: false;
      reason:
        | 'INVALID_INPUT'
        | 'PROPOSAL_NOT_FOUND'
        | 'NOT_ELIGIBLE'
        | 'NOT_ACTIVE_MEMBER'
        | 'ALREADY_VOTED'
        | 'CLOSED';
      // The voting was closed by the deadline while this vote arrived: the result event.
      events?: WrittenEvent[];
    };

type LockedProposal = {
  id: string;
  communityId: string;
  type: 'PROJECT' | 'RULES';
  projectId: string | null;
  eventId: string;
  status: 'OPEN' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  rules: Prisma.JsonValue;
  closesAt: Date;
};

// Locks the proposal row until the end of the transaction and reads it again, so what is
// read is what the last committed transaction left. Two votes at the same time wait for one
// another here: without it, both could miss that together they close the voting.
async function lockProposal(
  tx: Prisma.TransactionClient,
  proposalId: string
): Promise<LockedProposal | null> {
  await tx.$queryRaw`SELECT id FROM "Proposal" WHERE id = ${proposalId} FOR UPDATE`;

  return tx.proposal.findUnique({
    where: { id: proposalId },
    select: {
      id: true,
      communityId: true,
      type: true,
      projectId: true,
      eventId: true,
      status: true,
      rules: true,
      closesAt: true
    }
  });
}

async function countVotes(tx: Prisma.TransactionClient, proposalId: string) {
  const [eligible, grouped] = await Promise.all([
    tx.proposalVoter.count({ where: { proposalId } }),
    tx.vote.groupBy({ by: ['choice'], where: { proposalId }, _count: { _all: true } })
  ]);

  const countOf = (choice: 'YES' | 'NO') =>
    grouped.find((row) => row.choice === choice)?._count._all ?? 0;

  return { eligible, yes: countOf('YES'), no: countOf('NO') };
}

// The rules copied into the proposal when it opened: the only rules this voting ever uses.
function rulesOf(proposal: LockedProposal) {
  const { quorumPercent, approvalPercent } = rulesSnapshotSchema.parse(proposal.rules);

  return { quorumPercent, approvalPercent };
}

// The title and the author of what is being voted on, taken from the proposal event.
async function subjectOf(tx: Prisma.TransactionClient, proposal: LockedProposal) {
  const event = await tx.event.findUniqueOrThrow({
    where: { id: proposal.eventId },
    select: { authorId: true, content: true }
  });

  return { authorId: event.authorId, title: parseProposalContent(event.content).title };
}

const OUTCOME_MESSAGES = {
  APPROVED: 'foi aprovada',
  REJECTED: 'foi rejeitada',
  EXPIRED: 'expirou sem quórum'
} as const;

// Where the result meets the type of the proposal. A project moves to the state of the
// result; an approved rule change becomes the new rules. A rejected or expired rule change
// changes nothing: the result event (4112) is the whole record of it.
async function applyResult(
  tx: Prisma.TransactionClient,
  proposal: LockedProposal,
  outcome: VotingOutcome
) {
  if (proposal.type === 'PROJECT' && proposal.projectId) {
    const applied = await applyProjectResult(tx, proposal.projectId, outcome);

    // Anything but success would leave the project and the voting disagreeing: undo it all.
    if (!applied.success) {
      throw new Error(`Could not apply the result to the project: ${applied.reason}`);
    }
  }

  if (proposal.type === 'RULES' && outcome === 'APPROVED') {
    await applyRulesResult(tx, proposal);
  }
}

// Closes a voting that is open and locked, inside the caller's transaction: writes the result
// (event 4112, signed by the system), marks the proposal and applies the result to what was
// proposed. `closedAt` is the deadline when it closed by time, and now when it closed early.
async function closeProposal(
  tx: Prisma.TransactionClient,
  proposal: LockedProposal,
  outcome: VotingOutcome,
  closedAt: Date
): Promise<WrittenEvent> {
  const counts = await countVotes(tx, proposal.id);

  const content: ResultContent = {
    outcome,
    eligible: counts.eligible,
    yes: counts.yes,
    no: counts.no,
    closedAt: closedAt.toISOString()
  };

  const event = await tx.event.create({
    data: {
      communityId: proposal.communityId,
      authorId: ARENIUM_USER_ID,
      kind: RESULT_KIND,
      tags: [
        ['h', proposal.communityId],
        [EVENT_TAG, proposal.eventId]
      ],
      content: JSON.stringify(content)
    }
  });

  const updated = await tx.proposal.updateMany({
    where: { id: proposal.id, status: 'OPEN' },
    data: { status: outcome, closedAt, resultEventId: event.id }
  });

  if (updated.count !== 1) {
    throw new Error('The proposal was already closed');
  }

  await applyResult(tx, proposal, outcome);

  const { title } = await subjectOf(tx, proposal);

  await notifyMembers(tx, null, {
    communityId: proposal.communityId,
    type: 'VOTING_CLOSED',
    title: 'Votação encerrada',
    message: `A votação de "${title}" ${OUTCOME_MESSAGES[outcome]}.`,
    eventKey: `voting-closed:${proposal.id}`
  });

  return event;
}

// Registers a vote and, when the votes that are still missing can no longer change the
// result, closes the voting in the same transaction. The author comes from the session, never
// from the request.
export async function castVote(
  proposalId: string,
  userId: string,
  input: unknown,
  communityId?: string
): Promise<CastVoteResult> {
  const parsed = voteContentSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  const vote = parsed.data;

  return getPrisma().$transaction(async (tx): Promise<CastVoteResult> => {
    const known = await tx.proposal.findUnique({
      where: { id: proposalId },
      select: { communityId: true }
    });

    if (!known || (communityId && known.communityId !== communityId)) {
      return { success: false, reason: 'PROPOSAL_NOT_FOUND' };
    }

    const community = await lockCommunity(tx, known.communityId, 'SHARE');

    if (community.state !== 'ACTIVE') {
      return { success: false, reason: 'PROPOSAL_NOT_FOUND' };
    }

    const proposal = await lockProposal(tx, proposalId);

    if (!proposal) {
      return { success: false, reason: 'PROPOSAL_NOT_FOUND' };
    }

    if (proposal.status !== 'OPEN') {
      return { success: false, reason: 'CLOSED' };
    }

    // The deadline passed and nobody closed the voting yet: close it now, as of the deadline.
    const now = new Date();

    if (now.getTime() >= proposal.closesAt.getTime()) {
      const counts = await countVotes(tx, proposal.id);
      const outcome = tally(counts, rulesOf(proposal), true) as VotingOutcome;
      const result = await closeProposal(tx, proposal, outcome, proposal.closesAt);

      return { success: false, reason: 'CLOSED', events: [result] };
    }

    const voter = await tx.proposalVoter.findUnique({
      where: { proposalId_userId: { proposalId, userId } },
      select: { userId: true }
    });

    if (!voter) {
      return { success: false, reason: 'NOT_ELIGIBLE' };
    }

    // Leaving the community does not remove anyone from the list (they still count for the
    // quorum), but only a member can act on the community's behalf.
    await lockMembership(tx, proposal.communityId, userId);
    const membership = await tx.communityMembership.findFirst({
      where: { communityId: proposal.communityId, userId, status: 'ACTIVE' },
      select: { id: true }
    });

    if (!membership) {
      return { success: false, reason: 'NOT_ACTIVE_MEMBER' };
    }

    const previous = await tx.vote.findUnique({
      where: { proposalId_userId: { proposalId, userId } },
      select: { id: true }
    });

    if (previous) {
      return { success: false, reason: 'ALREADY_VOTED' };
    }

    const event = await tx.event.create({
      data: {
        communityId: proposal.communityId,
        authorId: userId,
        kind: VOTE_KIND,
        tags: [
          ['h', proposal.communityId],
          [EVENT_TAG, proposal.eventId]
        ],
        content: JSON.stringify(vote)
      }
    });

    await tx.vote.create({
      data: {
        proposalId,
        userId,
        choice: vote.choice === 'yes' ? 'YES' : 'NO',
        objection: vote.choice === 'no' ? (vote.objection === 'change' ? 'CHANGE' : 'VETO') : null,
        comment: vote.choice === 'no' ? vote.comment : null,
        eventId: event.id
      }
    });

    const subject = await subjectOf(tx, proposal);

    // The choice is not repeated here: the voting card already shows it to the members.
    if (subject.authorId !== userId) {
      await notifyUsers(tx, [subject.authorId], {
        communityId: proposal.communityId,
        type: 'VOTE_CAST',
        title: 'Novo voto',
        message: `Há um novo voto em "${subject.title}".`,
        eventKey: `vote:${proposalId}:${userId}`
      });
    }

    const events: WrittenEvent[] = [event];
    const outcome = tally(await countVotes(tx, proposal.id), rulesOf(proposal), false);

    if (outcome === 'OPEN') {
      return { success: true, events, closed: null };
    }

    events.push(await closeProposal(tx, proposal, outcome, new Date()));

    return { success: true, events, closed: outcome };
  });
}

// There are no scheduled jobs in this app, so a voting whose deadline passed is closed the
// next time someone looks at the community (or tries to vote). It closes as of the deadline,
// not as of the moment somebody looked. Each voting closes in its own transaction.
export async function closeDueProposals(
  communityId: string,
  now: Date = new Date()
): Promise<WrittenEvent[]> {
  const prisma = getPrisma();
  const due = await prisma.proposal.findMany({
    where: { communityId, status: 'OPEN', closesAt: { lte: now } },
    select: { id: true }
  });

  const written: WrittenEvent[] = [];

  for (const { id } of due) {
    const events = await prisma.$transaction(async (tx) => {
      const community = await lockCommunity(tx, communityId, 'SHARE');

      if (community.state !== 'ACTIVE') return [];

      // Locked and read again: someone may have closed it meanwhile.
      const proposal = await lockProposal(tx, id);

      if (!proposal || proposal.status !== 'OPEN' || proposal.closesAt.getTime() > now.getTime()) {
        return [];
      }

      const counts = await countVotes(tx, proposal.id);
      const outcome = tally(counts, rulesOf(proposal), true) as VotingOutcome;

      return [await closeProposal(tx, proposal, outcome, proposal.closesAt)];
    });

    written.push(...events);
  }

  return written;
}

// Every open voting is always listed (a voting that is still open must never disappear from
// the page), plus the latest ones that already closed.
const CLOSED_VIEW_LIMIT = 20;

const VIEW_SELECT = {
  id: true,
  eventId: true,
  projectId: true,
  status: true,
  rules: true,
  closesAt: true,
  closedAt: true,
  createdAt: true,
  voters: { select: { userId: true } },
  event: { select: { content: true, authorId: true } },
  _count: { select: { voters: true } }
} as const;

export async function listProposalViews(
  communityId: string,
  userId: string
): Promise<ProposalView[]> {
  const prisma = getPrisma();
  const [open, closed] = await Promise.all([
    prisma.proposal.findMany({
      where: { communityId, status: 'OPEN' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: VIEW_SELECT
    }),
    prisma.proposal.findMany({
      where: { communityId, status: { not: 'OPEN' } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: CLOSED_VIEW_LIMIT,
      select: VIEW_SELECT
    })
  ]);
  const proposals = [...open, ...closed];

  const votes = await getPrisma().vote.findMany({
    where: { proposalId: { in: proposals.map((proposal) => proposal.id) } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { proposalId: true, userId: true, choice: true, objection: true, comment: true }
  });

  return proposals.map((proposal) => {
    const own = votes
      .filter((vote) => vote.proposalId === proposal.id)
      .map(({ userId: voter, choice, objection, comment }) => ({
        userId: voter,
        choice,
        objection,
        comment
      }));

    const rules = rulesSnapshotSchema.parse(proposal.rules);

    return {
      proposalId: proposal.id,
      eventId: proposal.eventId,
      projectId: proposal.projectId,
      content: proposal.event.content,
      authorId: proposal.event.authorId,
      status: proposal.status,
      closesAt: proposal.closesAt,
      closedAt: proposal.closedAt,
      eligible: proposal._count.voters,
      yes: own.filter((vote) => vote.choice === 'YES').length,
      no: own.filter((vote) => vote.choice === 'NO').length,
      requiredVotes: requiredVotes(proposal._count.voters, rules.quorumPercent),
      canVote: proposal.voters.some((voter) => voter.userId === userId),
      myVote: own.find((vote) => vote.userId === userId) ?? null,
      votes: own
    };
  });
}
