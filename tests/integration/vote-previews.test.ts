// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RULESET } from '../../src/lib/governance/ruleset';
import { getPrisma } from '../../src/lib/server/db';
import { createCommunity } from '../../src/lib/server/services/community';
import { proposeRulesChange } from '../../src/lib/server/services/rules-proposal';
import { getOpenVotePreview, getPendingVote } from '../../src/lib/server/services/vote-previews';
import { castVote } from '../../src/lib/server/services/voting';
import { cleanupTestData } from './helpers/cleanup';
import { createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const testEmails = ['preview-owner@example.com', 'preview-a@example.com', 'preview-b@example.com'];
const testCommunityNames = ['Preview Community'];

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
    rules: { ...DEFAULT_RULESET, quorumPercent: 70 }
  });
  if (!result.success) throw new Error(`Could not propose: ${result.reason}`);

  return prisma.proposal.findUniqueOrThrow({ where: { eventId: result.event.id } });
}

describe('vote previews', () => {
  it('shows nothing while no voting is open', async () => {
    expect(await getPendingVote(ownerId)).toBeNull();
    expect(await getOpenVotePreview(communityId)).toBeNull();
  });

  it('shows the open voting to who has not voted yet, and stops after the vote', async () => {
    const proposal = await propose();

    const pending = await getPendingVote(ownerId);
    expect(pending).toMatchObject({
      waiting: 1,
      vote: {
        proposalId: proposal.id,
        communityId,
        communityName: testCommunityNames[0],
        description: 'Mais gente precisa participar.',
        votes: 0,
        eligible: 3
      }
    });

    const voted = await castVote(proposal.id, ownerId, { choice: 'yes' });
    if (!voted.success) throw new Error(`Could not vote: ${voted.reason}`);

    expect(await getPendingVote(ownerId)).toBeNull();
    expect(await getPendingVote(bId)).toMatchObject({ vote: { votes: 1 } });
  });

  it('leaves out the votings of a community the person left', async () => {
    await propose();
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: bId },
      data: { status: 'LEFT' }
    });

    expect(await getPendingVote(bId)).toBeNull();
  });

  it('shows the open voting on the public page, until its deadline', async () => {
    const proposal = await propose();

    expect(await getOpenVotePreview(communityId)).toMatchObject({ proposalId: proposal.id });
    expect(await getOpenVotePreview(communityId, new Date(Date.now() + 365 * 86_400_000))).toBe(
      null
    );
  });
});
