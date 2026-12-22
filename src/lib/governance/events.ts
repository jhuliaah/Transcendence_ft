// Kinds and contents of the governance events. They live in the same `Event` table as the
// chat messages (kind 1) and the friendships (kind 4200). The `content` is a JSON text,
// checked with zod when it is written and again when it is read.

import { z } from 'zod';

export const RULES_KIND = 4100;
export const PROPOSAL_KIND = 4110;
export const VOTE_KIND = 4111;
export const RESULT_KIND = 4112;

export const GOVERNANCE_KINDS: readonly number[] = [
  RULES_KIND,
  PROPOSAL_KIND,
  VOTE_KIND,
  RESULT_KIND
];

// Tag that points to another event: a vote or a result points to the proposal (4110).
export const EVENT_TAG = 'e';

// The community rules copied into a proposal when it opens. Every voting keeps using its own
// copy, so nothing changes in a voting that is already open when the rules change later.
// TEMPORARY: the shared `ruleset.ts` (#11) will own this schema.
export const rulesSnapshotSchema = z.object({
  quorumPercent: z.number().int().min(1).max(100),
  approvalPercent: z.number().int().min(0).max(99),
  votingDays: z.number().int().min(1).max(90),
  minCommunityShare: z.number().int().min(0).max(100),
  whoCanVote: z.enum(['ALL_MEMBERS', 'ADMINS']),
  minMemberDays: z.number().int().min(0).max(3650),
  text: z.string().max(5000)
});

export type RulesSnapshot = z.infer<typeof rulesSnapshotSchema>;

const proposalTaskSchema = z.object({
  title: z.string(),
  description: z.string(),
  stack: z.string(),
  capacity: z.number().int().positive(),
  share: z.number().int().min(1).max(100)
});

// 4110: the proposal, a complete copy of what is being voted on, frozen at submission.
// `type`, `rules` and `closesAt` exist in every proposal; the rest belongs to the type.
export const projectProposalContentSchema = z.object({
  type: z.literal('project'),
  projectId: z.string().min(1),
  title: z.string(),
  description: z.string(),
  communityShare: z.number().int().min(0).max(100),
  tasks: z.array(proposalTaskSchema),
  rules: rulesSnapshotSchema,
  closesAt: z.iso.datetime()
});

export const proposalContentSchema = projectProposalContentSchema;

export type ProposalContent = z.infer<typeof proposalContentSchema>;
export type ProposalTaskSnapshot = z.infer<typeof proposalTaskSchema>;

export function parseProposalContent(content: string): ProposalContent {
  return proposalContentSchema.parse(JSON.parse(content));
}

export const COMMENT_MAX_CHARS = 1000;

// 4111: a vote. A No says what it asks for (changes or a veto) and why. A veto counts as a
// No: what else it means is up to the community rules.
export const voteContentSchema = z.discriminatedUnion('choice', [
  z.object({ choice: z.literal('yes') }),
  z.object({
    choice: z.literal('no'),
    objection: z.enum(['change', 'veto']),
    comment: z
      .string()
      .trim()
      .min(1, 'Escreva o motivo do Não.')
      .max(COMMENT_MAX_CHARS, `O comentário pode ter no máximo ${COMMENT_MAX_CHARS} caracteres.`)
  })
]);

export type VoteContent = z.infer<typeof voteContentSchema>;

// 4112: the result, written by the system when the voting closes.
export const resultContentSchema = z.object({
  outcome: z.enum(['APPROVED', 'REJECTED', 'EXPIRED']),
  eligible: z.number().int().min(1),
  yes: z.number().int().min(0),
  no: z.number().int().min(0),
  closedAt: z.iso.datetime()
});

export type ResultContent = z.infer<typeof resultContentSchema>;

export function parseVoteContent(content: string): VoteContent {
  return voteContentSchema.parse(JSON.parse(content));
}

export function parseResultContent(content: string): ResultContent {
  return resultContentSchema.parse(JSON.parse(content));
}
