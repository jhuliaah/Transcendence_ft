import { z } from 'zod';
import { EVENT_TAG, parseProposalContent, RULES_KIND } from '../../governance/events';
import { rulesetSchema } from '../../governance/ruleset';
import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { ARENIUM_USER_ID } from '../system-user';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { getCurrentRuleset } from './current-ruleset';
import { NoEligibleVotersError, openProposal } from './proposal';
import type { WrittenEvent } from './voting';

export const REASON_MAX_CHARS = 1000;

export const rulesChangeSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Explique por que mudar as regras.')
    .max(REASON_MAX_CHARS, `O motivo pode ter no máximo ${REASON_MAX_CHARS} caracteres.`),
  rules: rulesetSchema
});

export type ProposeRulesResult =
  | { success: true; event: WrittenEvent }
  | {
      success: false;
      reason:
        | 'INVALID_INPUT'
        | 'COMMUNITY_NOT_FOUND'
        | 'NOT_ACTIVE_MEMBER'
        | 'ALREADY_OPEN'
        | 'UNCHANGED'
        | 'NO_ELIGIBLE_VOTERS';
    };

// Opens a voting to change the rules. Any active member may propose; the voting itself uses
// the rules in force now, copied into the proposal like any other.
export async function proposeRulesChange(
  communityId: string,
  userId: string,
  input: unknown
): Promise<ProposeRulesResult> {
  const parsed = rulesChangeSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, reason: 'INVALID_INPUT' };
  }

  try {
    return await getPrisma().$transaction(async (tx): Promise<ProposeRulesResult> => {
      // UPDATE, not SHARE: two members proposing at the same time wait for one another here,
      // so the check below never lets two rule changes open together.
      const community = await lockCommunity(tx, communityId, 'UPDATE');

      if (community.state !== 'ACTIVE') {
        return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
      }

      if (!(await lockMembership(tx, communityId, userId))) {
        return { success: false, reason: 'NOT_ACTIVE_MEMBER' };
      }

      // One rule change at a time: two approved changes would overwrite one another.
      const open = await tx.proposal.count({
        where: { communityId, type: 'RULES', status: 'OPEN' }
      });

      if (open > 0) {
        return { success: false, reason: 'ALREADY_OPEN' };
      }

      const current = await getCurrentRuleset(tx, communityId);

      // Both went through the same schema, so the same rules give the same text.
      if (JSON.stringify(current) === JSON.stringify(parsed.data.rules)) {
        return { success: false, reason: 'UNCHANGED' };
      }

      const opened = await openProposal(tx, {
        communityId,
        authorId: userId,
        projectId: null,
        ruleset: current,
        body: {
          type: 'rules',
          title: 'Mudança nas regras',
          description: parsed.data.reason,
          newRules: parsed.data.rules
        }
      });

      const event = await tx.event.findUniqueOrThrow({ where: { id: opened.eventId } });

      return { success: true, event };
    });
  } catch (error) {
    if (error instanceof NoEligibleVotersError) {
      return { success: false, reason: 'NO_ELIGIBLE_VOTERS' };
    }

    throw error;
  }
}

// Called inside the transaction that closes an approved rules voting: the new rules become a
// new version (event 4100), signed by the system and pointing to the proposal that made it.
export async function applyRulesResult(
  tx: Prisma.TransactionClient,
  proposal: { communityId: string; eventId: string }
): Promise<void> {
  const event = await tx.event.findUniqueOrThrow({
    where: { id: proposal.eventId },
    select: { content: true }
  });

  const content = parseProposalContent(event.content);

  if (content.type !== 'rules') {
    throw new Error('A rules result was applied to a proposal that is not about rules');
  }

  await tx.event.create({
    data: {
      communityId: proposal.communityId,
      authorId: ARENIUM_USER_ID,
      kind: RULES_KIND,
      tags: [
        ['h', proposal.communityId],
        [EVENT_TAG, proposal.eventId]
      ],
      content: JSON.stringify(content.newRules)
    }
  });
}
