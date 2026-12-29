// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { RULES_KIND } from '../../src/lib/governance/events';
import { DEFAULT_RULESET } from '../../src/lib/governance/ruleset';
import { getPrisma } from '../../src/lib/server/db';
import { createCommunity } from '../../src/lib/server/services/community';
import { getCurrentRuleset } from '../../src/lib/server/services/current-ruleset';
import { proposeRulesChange } from '../../src/lib/server/services/rules-proposal';
import { castVote } from '../../src/lib/server/services/voting';
import { cleanupTestData } from './helpers/cleanup';
import { createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const testEmails = ['rules-owner@example.com', 'rules-a@example.com', 'rules-b@example.com'];
const testCommunityNames = ['Rules Community'];

const YES = { choice: 'yes' };
const NO = { choice: 'no', objection: 'change', comment: 'Prefiro como está.' };
const NEW_RULES = { ...DEFAULT_RULESET, quorumPercent: 70 };

// Three people may vote with the default rules (50% / 50%): 2 Yes approve, 2 No reject.
let communityId: string;
let ownerId: string;
let aId: string;
let bId: string;

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const users = await Promise.all(
    testEmails.map((email, index) => createTestUser(email, ['Owner', 'A', 'B'][index]))
  );
  [ownerId, aId, bId] = users.map((user) => user.id);

  const created = await createCommunity(
    { name: testCommunityNames[0], visibility: 'PUBLIC', joinPolicy: 'OPEN' },
    ownerId
  );
  if (!created.success) throw new Error('Could not create the community');
  communityId = created.community.id;

  await Promise.all([
    createTestMembership({ userId: aId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: bId, communityId, role: 'MEMBER', status: 'ACTIVE' })
  ]);
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

async function propose() {
  const result = await proposeRulesChange(communityId, aId, {
    reason: 'Mais gente precisa participar.',
    rules: NEW_RULES
  });
  if (!result.success) throw new Error(`Could not propose: ${result.reason}`);

  return prisma.proposal.findUniqueOrThrow({ where: { eventId: result.event.id } });
}

describe('changing the rules by voting', () => {
  it('opens a rules voting decided by the rules in force', async () => {
    const proposal = await propose();

    expect(proposal.type).toBe('RULES');
    expect(proposal.projectId).toBeNull();
    expect(proposal.rules).toEqual(DEFAULT_RULESET);
    expect(await prisma.proposalVoter.count({ where: { proposalId: proposal.id } })).toBe(3);
  });

  it('an approved change becomes the rules in force, pointing to its voting', async () => {
    const proposal = await propose();

    await castVote(proposal.id, aId, YES);
    const last = await castVote(proposal.id, ownerId, YES);

    expect(last).toMatchObject({ success: true, closed: 'APPROVED' });
    await expect(getCurrentRuleset(prisma, communityId)).resolves.toEqual(NEW_RULES);

    const versions = await prisma.event.findMany({
      where: { communityId, kind: RULES_KIND },
      orderBy: { seq: 'asc' }
    });
    expect(versions).toHaveLength(2);
    expect(versions[1].tags).toContainEqual(['e', proposal.eventId]);
  });

  it('a rejected change leaves the rules as they were', async () => {
    const proposal = await propose();

    await castVote(proposal.id, aId, NO);
    const last = await castVote(proposal.id, bId, NO);

    expect(last).toMatchObject({ success: true, closed: 'REJECTED' });
    await expect(getCurrentRuleset(prisma, communityId)).resolves.toEqual(DEFAULT_RULESET);
  });

  it('refuses a second change while one is open, and a change that changes nothing', async () => {
    await propose();

    await expect(
      proposeRulesChange(communityId, bId, { reason: 'Outra.', rules: NEW_RULES })
    ).resolves.toEqual({ success: false, reason: 'ALREADY_OPEN' });

    await prisma.proposal.updateMany({ where: { communityId }, data: { status: 'REJECTED' } });

    await expect(
      proposeRulesChange(communityId, bId, { reason: 'Igual.', rules: DEFAULT_RULESET })
    ).resolves.toEqual({ success: false, reason: 'UNCHANGED' });
  });

  it('refuses who is not an active member', async () => {
    const outsider = await createTestUser('rules-outsider@example.com', 'Out');

    try {
      await expect(
        proposeRulesChange(communityId, outsider.id, { reason: 'Quero.', rules: NEW_RULES })
      ).resolves.toEqual({ success: false, reason: 'NOT_ACTIVE_MEMBER' });
    } finally {
      await cleanupTestData({ userEmails: ['rules-outsider@example.com'], communityNames: [] });
    }
  });
});
