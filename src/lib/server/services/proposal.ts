import { addDays, selectVoters } from '../../governance/electorate';
import {
  PROPOSAL_KIND,
  proposalContentSchema,
  type ProposalContent
} from '../../governance/events';
import type { Prisma } from '../generated/prisma/client';
import type { Ruleset } from '../../governance/ruleset';
import { notifyMembers } from './activity-notification';

// Thrown inside the transaction to undo it: a voting nobody can vote in would leave the
// project stuck in VOTING forever.
export class NoEligibleVotersError extends Error {
  constructor() {
    super('No member is allowed to vote on this proposal');
  }
}

// What the proposal says about its subject. The common parts (`rules`, `closesAt`) are added
// here, so every kind of proposal gets them the same way.
// Omit applied to each kind of proposal on its own: Omit on the union would keep only the
// fields that both kinds have.
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type ProposalBody = OmitEach<ProposalContent, 'rules' | 'closesAt'>;

export type OpenProposalInput = {
  communityId: string;
  // The member who proposes. The event is signed by this person.
  authorId: string;
  // Only for project proposals.
  projectId: string | null;
  body: ProposalBody;
  // The rules in force right now. They are copied into the proposal.
  ruleset: Ruleset;
  now?: Date;
};

export type OpenedProposal = {
  proposalId: string;
  eventId: string;
  closesAt: Date;
  voterIds: string[];
};

// Opens a voting inside the caller's transaction, which must already hold the community lock.
// It does not know what is being voted on: the project (or, later, a rule change) is part of
// `body`. Writes the event (the history) and the proposal and its frozen list of voters (the
// current state) together, so one cannot exist without the other.
export async function openProposal(
  tx: Prisma.TransactionClient,
  input: OpenProposalInput
): Promise<OpenedProposal> {
  const now = input.now ?? new Date();
  const closesAt = addDays(now, input.ruleset.votingDays);

  const members = await tx.communityMembership.findMany({
    where: { communityId: input.communityId, status: 'ACTIVE' },
    select: { userId: true, role: true, joinedAt: true }
  });

  const voterIds = selectVoters(members, input.ruleset, now);

  if (voterIds.length === 0) {
    throw new NoEligibleVotersError();
  }

  const content = proposalContentSchema.parse({
    ...input.body,
    rules: input.ruleset,
    closesAt: closesAt.toISOString()
  });

  const event = await tx.event.create({
    data: {
      communityId: input.communityId,
      authorId: input.authorId,
      kind: PROPOSAL_KIND,
      tags: [['h', input.communityId]],
      content: JSON.stringify(content)
    },
    select: { id: true }
  });

  const proposal = await tx.proposal.create({
    data: {
      communityId: input.communityId,
      type: input.body.type === 'rules' ? 'RULES' : 'PROJECT',
      projectId: input.projectId,
      eventId: event.id,
      rules: content.rules,
      closesAt,
      voters: { create: voterIds.map((userId) => ({ userId })) }
    },
    select: { id: true }
  });

  await notifyMembers(tx, input.authorId, {
    communityId: input.communityId,
    type: 'VOTING_OPENED',
    title: 'Votação aberta',
    message: `A votação de "${content.title}" está aberta.`,
    eventKey: `voting-opened:${proposal.id}`
  });

  return { proposalId: proposal.id, eventId: event.id, closesAt, voterIds };
}
