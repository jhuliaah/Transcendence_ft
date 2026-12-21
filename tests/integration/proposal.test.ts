// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parseProposalContent, PROPOSAL_KIND } from '../../src/lib/governance/events';
import { getPrisma } from '../../src/lib/server/db';
import { loadHistory } from '../../src/lib/server/chat/store';
import type { Ruleset } from '../../src/lib/server/services/current-ruleset';
import { createProject, submitProject, updateProject } from '../../src/lib/server/services/project';
import { NoEligibleVotersError, openProposal } from '../../src/lib/server/services/proposal';
import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const testEmails = [
  'proposal-author@example.com',
  'proposal-owner@example.com',
  'proposal-member@example.com',
  'proposal-left@example.com',
  'proposal-late@example.com'
];
const testCommunityNames = ['Proposal Community'];

const DAY_MS = 24 * 60 * 60 * 1000;

const RULESET: Ruleset = {
  quorumPercent: 50,
  approvalPercent: 50,
  votingDays: 7,
  minCommunityShare: 0,
  whoCanVote: 'ALL_MEMBERS',
  minMemberDays: 0,
  text: ''
};

let communityId: string;
let authorId: string;
let ownerId: string;
let memberId: string;
let leftId: string;
let lateId: string;

async function createDraft() {
  const result = await createProject(
    { title: 'Proposal project', description: 'Project description' },
    communityId,
    authorId
  );

  if (!result.success) {
    throw new Error(`Could not create test project: ${result.reason}`);
  }

  // A project can only be submitted with tasks that add up to 100%.
  await prisma.projectTask.create({
    data: {
      projectId: result.project.id,
      title: 'Whole project',
      description: 'The whole work',
      stack: 'Node',
      capacity: 2,
      percent: 100
    }
  });

  return result.project;
}

function proposalOf(projectId: string) {
  return prisma.proposal.findUniqueOrThrow({
    where: { projectId },
    include: { voters: true, event: true }
  });
}

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const users = await Promise.all([
    createTestUser(testEmails[0], 'Proposal Author'),
    createTestUser(testEmails[1], 'Proposal Owner'),
    createTestUser(testEmails[2], 'Proposal Member'),
    createTestUser(testEmails[3], 'Proposal Left'),
    createTestUser(testEmails[4], 'Proposal Late')
  ]);

  [authorId, ownerId, memberId, leftId, lateId] = users.map((user) => user.id);

  const community = await createTestCommunity({ name: testCommunityNames[0] });
  communityId = community.id;

  await Promise.all([
    createTestMembership({ userId: ownerId, communityId, role: 'OWNER', status: 'ACTIVE' }),
    createTestMembership({ userId: authorId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: memberId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: leftId, communityId, role: 'MEMBER', status: 'LEFT' })
  ]);
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

describe('submitting a project opens a voting', () => {
  it('writes the 4110 event, the proposal and the frozen list of voters together', async () => {
    const project = await createDraft();
    const before = Date.now();

    expect((await submitProject(project.id, authorId)).success).toBe(true);

    const proposal = await proposalOf(project.id);

    expect(proposal).toMatchObject({
      communityId,
      type: 'PROJECT',
      status: 'OPEN',
      resultEventId: null,
      closedAt: null
    });

    // Event: signed by the author, in the community, with a complete copy of the project.
    expect(proposal.event).toMatchObject({ kind: PROPOSAL_KIND, authorId, communityId });
    expect(proposal.event.tags).toEqual([['h', communityId]]);

    const content = parseProposalContent(proposal.event.content);
    expect(content).toMatchObject({
      type: 'project',
      projectId: project.id,
      title: 'Proposal project',
      description: 'Project description',
      rules: RULESET
    });

    // The deadline is the voting days after the submission, in the event and in the row.
    expect(proposal.closesAt.toISOString()).toBe(content.closesAt);
    expect(proposal.closesAt.getTime()).toBeGreaterThanOrEqual(before + 7 * DAY_MS);
    expect(proposal.closesAt.getTime()).toBeLessThanOrEqual(Date.now() + 7 * DAY_MS);

    // The rules are copied into the proposal.
    expect(proposal.rules).toEqual(RULESET);

    // Only active members are on the list: the member who left is not.
    expect(proposal.voters.map((voter) => voter.userId).sort()).toEqual(
      [ownerId, authorId, memberId].sort()
    );
  });

  it('does not let a member who joins later vote, nor remove one who leaves later', async () => {
    const project = await createDraft();
    await submitProject(project.id, authorId);

    await createTestMembership({ userId: lateId, communityId, role: 'MEMBER', status: 'ACTIVE' });
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: memberId },
      data: { status: 'LEFT' }
    });

    const voters = (await proposalOf(project.id)).voters.map((voter) => voter.userId);

    expect(voters).not.toContain(lateId);
    expect(voters).toContain(memberId);
  });

  it('shows the proposal in the history as its own kind and does not change the copy later', async () => {
    const project = await createDraft();
    await submitProject(project.id, authorId);

    // The history carries the proposal (kind 4110) for the card, never as a chat message.
    const history = await loadHistory(communityId);
    expect(history.map((event) => event.kind)).toEqual([4110]);
    expect(history[0].authorId).toBe(authorId);

    // The draft can no longer be edited, and the copy in the event is the frozen one.
    expect(
      await updateProject(project.id, authorId, {
        title: 'Changed',
        description: 'Changed too'
      })
    ).toEqual({ success: false, reason: 'NOT_DRAFT' });

    const content = parseProposalContent((await proposalOf(project.id)).event.content);
    expect(content.title).toBe('Proposal project');
  });

  it('opens exactly one voting when the author submits concurrently', async () => {
    const project = await createDraft();

    const results = await Promise.all([
      submitProject(project.id, authorId),
      submitProject(project.id, authorId),
      submitProject(project.id, authorId)
    ]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(await prisma.proposal.count({ where: { projectId: project.id } })).toBe(1);
    expect(await prisma.event.count({ where: { communityId, kind: PROPOSAL_KIND } })).toBe(1);
  });

  it('does not open a voting for a project that fails the checks', async () => {
    const project = await createDraft();
    await prisma.project.update({ where: { id: project.id }, data: { title: '   ' } });

    expect((await submitProject(project.id, authorId)).success).toBe(false);
    expect(await prisma.proposal.count({ where: { projectId: project.id } })).toBe(0);
    expect(await prisma.event.count({ where: { communityId, kind: PROPOSAL_KIND } })).toBe(0);
  });

  it('refuses a draft edit from an author who left the community', async () => {
    const project = await createDraft();
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: authorId },
      data: { status: 'LEFT' }
    });

    expect(
      await updateProject(project.id, authorId, { title: 'Changed', description: 'Changed too' })
    ).toEqual({ success: false, reason: 'NOT_ACTIVE_MEMBER' });
  });
});

describe('openProposal with other rules', () => {
  function open(ruleset: Ruleset, projectId: string | null = null) {
    return prisma.$transaction((tx) =>
      openProposal(tx, {
        communityId,
        authorId,
        projectId,
        ruleset,
        body: {
          type: 'project',
          projectId: projectId ?? 'none',
          title: 'Rules test',
          description: 'Rules test',
          communityShare: 0,
          tasks: []
        }
      })
    );
  }

  it('lets only OWNER and ADMIN vote when the rule says ADMINS', async () => {
    const opened = await open({ ...RULESET, whoCanVote: 'ADMINS' });

    expect(opened.voterIds).toEqual([ownerId]);
  });

  it('uses the voting days of the rules and stores a copy of the rules', async () => {
    const rules: Ruleset = { ...RULESET, votingDays: 3, quorumPercent: 70, approvalPercent: 60 };
    const before = Date.now();
    const opened = await open(rules);

    expect(opened.closesAt.getTime()).toBeGreaterThanOrEqual(before + 3 * DAY_MS);
    expect(opened.closesAt.getTime()).toBeLessThanOrEqual(Date.now() + 3 * DAY_MS);

    const proposal = await prisma.proposal.findUniqueOrThrow({ where: { id: opened.proposalId } });
    expect(proposal.rules).toEqual(rules);
  });

  it('requires the minimum time as a member, except for OWNER and ADMIN', async () => {
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: { in: [ownerId, authorId] } },
      data: { joinedAt: new Date(Date.now() - 30 * DAY_MS) }
    });
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: memberId },
      data: { joinedAt: new Date(Date.now() - 1 * DAY_MS) }
    });

    const opened = await open({ ...RULESET, minMemberDays: 7 });

    expect([...opened.voterIds].sort()).toEqual([ownerId, authorId].sort());
  });

  it('undoes everything when nobody may vote', async () => {
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: ownerId },
      data: { role: 'MEMBER' }
    });

    await expect(open({ ...RULESET, whoCanVote: 'ADMINS' })).rejects.toBeInstanceOf(
      NoEligibleVotersError
    );
    expect(await prisma.event.count({ where: { communityId, kind: PROPOSAL_KIND } })).toBe(0);
    expect(await prisma.proposal.count({ where: { communityId } })).toBe(0);
  });
});
