// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  parseResultContent,
  parseVoteContent,
  PROPOSAL_KIND,
  RESULT_KIND,
  VOTE_KIND
} from '../../src/lib/governance/events';
import { getPrisma } from '../../src/lib/server/db';
import { loadHistory } from '../../src/lib/server/chat/store';
import { createProject, submitProject } from '../../src/lib/server/services/project';
import {
  castVote,
  closeDueProposals,
  listProposalViews
} from '../../src/lib/server/services/voting';
import { ARENIUM_USER_ID } from '../../src/lib/server/system-user';
import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const testEmails = [
  'voting-author@example.com',
  'voting-owner@example.com',
  'voting-a@example.com',
  'voting-b@example.com',
  'voting-late@example.com',
  'voting-outsider@example.com'
];
const testCommunityNames = ['Voting Community'];

const YES = { choice: 'yes' };
const NO = { choice: 'no', objection: 'change', comment: 'Falta o prazo do design.' };

// Four people may vote: the owner, the author and two members. 50% / 50% rules, so with 4
// eligible members 3 Yes approve at once and 2 No reject at once.
let communityId: string;
let authorId: string;
let ownerId: string;
let aId: string;
let bId: string;
let lateId: string;
let outsiderId: string;
let projectId: string;
let proposalId: string;

async function openVoting() {
  const created = await createProject(
    { title: 'Voting project', description: 'Project description' },
    communityId,
    authorId
  );

  if (!created.success) throw new Error(`Could not create project: ${created.reason}`);

  await prisma.projectTask.create({
    data: {
      projectId: created.project.id,
      title: 'Whole project',
      description: 'The whole work',
      stack: 'Node',
      capacity: 2,
      percent: 100
    }
  });

  const submitted = await submitProject(created.project.id, authorId);

  if (!submitted.success) throw new Error(`Could not submit: ${submitted.reason}`);

  const proposal = await prisma.proposal.findUniqueOrThrow({
    where: { projectId: created.project.id }
  });

  return { projectId: created.project.id, proposalId: proposal.id };
}

const statusOfProject = async () =>
  (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).status;

const proposalOf = () => prisma.proposal.findUniqueOrThrow({ where: { id: proposalId } });

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const users = await Promise.all(
    testEmails.map((email, index) =>
      createTestUser(
        email,
        ['Voting Author', 'Voting Owner', 'Voting A', 'Voting B', 'Voting Late', 'Voting Out'][
          index
        ]
      )
    )
  );

  [authorId, ownerId, aId, bId, lateId, outsiderId] = users.map((user) => user.id);

  const community = await createTestCommunity({ name: testCommunityNames[0] });
  communityId = community.id;

  await Promise.all([
    createTestMembership({ userId: ownerId, communityId, role: 'OWNER', status: 'ACTIVE' }),
    createTestMembership({ userId: authorId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: aId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: bId, communityId, role: 'MEMBER', status: 'ACTIVE' })
  ]);

  ({ projectId, proposalId } = await openVoting());
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

describe('registering a vote', () => {
  it('saves the vote and its event, signed by the voter and pointing at the proposal', async () => {
    const result = await castVote(proposalId, aId, YES, communityId);

    expect(result).toMatchObject({ success: true, closed: null });

    const vote = await prisma.vote.findUniqueOrThrow({
      where: { proposalId_userId: { proposalId, userId: aId } },
      include: { event: true }
    });
    const proposal = await proposalOf();

    expect(vote).toMatchObject({ choice: 'YES', objection: null, comment: null });
    expect(vote.event).toMatchObject({ kind: VOTE_KIND, authorId: aId, communityId });
    expect(vote.event.tags).toEqual([
      ['h', communityId],
      ['e', proposal.eventId]
    ]);
    expect(parseVoteContent(vote.event.content)).toEqual({ choice: 'yes' });
  });

  it('asks a No for its objection and a comment', async () => {
    for (const input of [
      { choice: 'no' },
      { choice: 'no', objection: 'change' },
      { choice: 'no', objection: 'veto', comment: '   ' },
      { choice: 'maybe' }
    ]) {
      expect(await castVote(proposalId, aId, input, communityId)).toEqual({
        success: false,
        reason: 'INVALID_INPUT'
      });
    }

    expect(await prisma.vote.count({ where: { proposalId } })).toBe(0);

    expect((await castVote(proposalId, aId, NO, communityId)).success).toBe(true);
    expect(await prisma.vote.findFirstOrThrow({ where: { proposalId } })).toMatchObject({
      choice: 'NO',
      objection: 'CHANGE',
      comment: 'Falta o prazo do design.'
    });
  });

  it('counts a veto as a No', async () => {
    await castVote(proposalId, aId, { choice: 'no', objection: 'veto', comment: 'Não.' });
    await castVote(proposalId, bId, { choice: 'no', objection: 'veto', comment: 'Não.' });

    // Two No close it as REJECTED, like any other No.
    expect((await proposalOf()).status).toBe('REJECTED');
  });

  it('gives the author no special power: the author votes like anyone else', async () => {
    expect((await castVote(proposalId, authorId, YES)).success).toBe(true);
    expect(await prisma.vote.count({ where: { proposalId } })).toBe(1);
    expect((await proposalOf()).status).toBe('OPEN');
  });

  it('does not accept a second vote, even a different one', async () => {
    await castVote(proposalId, aId, YES);

    for (const input of [YES, NO]) {
      expect(await castVote(proposalId, aId, input)).toEqual({
        success: false,
        reason: 'ALREADY_VOTED'
      });
    }

    expect(await prisma.vote.count({ where: { proposalId, userId: aId } })).toBe(1);
  });

  it('never lets a registered vote change', async () => {
    await castVote(proposalId, aId, YES);

    await expect(
      prisma.vote.updateMany({ where: { proposalId, userId: aId }, data: { choice: 'NO' } })
    ).rejects.toThrow(/immutable/i);
    expect((await prisma.vote.findFirstOrThrow({ where: { proposalId } })).choice).toBe('YES');
  });

  it('refuses people who are not on the frozen list', async () => {
    await createTestMembership({ userId: lateId, communityId, role: 'MEMBER', status: 'ACTIVE' });

    for (const userId of [lateId, outsiderId]) {
      expect(await castVote(proposalId, userId, YES)).toEqual({
        success: false,
        reason: 'NOT_ELIGIBLE'
      });
    }

    expect(await prisma.vote.count({ where: { proposalId } })).toBe(0);
  });

  it('keeps a member who left on the list, but only a member can vote', async () => {
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: bId },
      data: { status: 'LEFT' }
    });

    expect(await castVote(proposalId, bId, YES)).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });

    // Still eligible: counts for the quorum.
    const [view] = await listProposalViews(communityId, ownerId);
    expect(view.eligible).toBe(4);
  });

  it('refuses a proposal of another community than the one in the URL', async () => {
    expect(await castVote(proposalId, aId, YES, 'cmother0000000000000000')).toEqual({
      success: false,
      reason: 'PROPOSAL_NOT_FOUND'
    });
    expect(await castVote('missing', aId, YES)).toEqual({
      success: false,
      reason: 'PROPOSAL_NOT_FOUND'
    });
  });

  it('refuses a vote in a deleted community', async () => {
    await prisma.community.update({ where: { id: communityId }, data: { deletedAt: new Date() } });

    expect(await castVote(proposalId, aId, YES)).toEqual({
      success: false,
      reason: 'PROPOSAL_NOT_FOUND'
    });
  });

  it('is protected by the database too', async () => {
    // Someone who is not on the list cannot have a vote row.
    const event = await prisma.event.create({
      data: { communityId, authorId: outsiderId, kind: VOTE_KIND, tags: [], content: '{}' }
    });

    await expect(
      prisma.vote.create({
        data: { proposalId, userId: outsiderId, choice: 'YES', eventId: event.id }
      })
    ).rejects.toThrow();

    // A No needs its objection and its comment, a Yes carries neither.
    const another = await prisma.event.create({
      data: { communityId, authorId: aId, kind: VOTE_KIND, tags: [], content: '{}' }
    });

    await expect(
      prisma.vote.create({ data: { proposalId, userId: aId, choice: 'NO', eventId: another.id } })
    ).rejects.toThrow();
    await expect(
      prisma.vote.create({
        data: { proposalId, userId: aId, choice: 'YES', comment: 'x', eventId: another.id }
      })
    ).rejects.toThrow();
  });
});

describe('closing the voting', () => {
  it('stays open while the missing votes can still change the result', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, YES);

    // 2 of 4 reached the quorum, but the other two could still make it a tie.
    expect((await proposalOf()).status).toBe('OPEN');
    expect(await statusOfProject()).toBe('VOTING');
  });

  it('approves at once when the votes that are missing cannot change it', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, YES);
    const last = await castVote(proposalId, authorId, YES);

    expect(last).toMatchObject({ success: true, closed: 'APPROVED' });

    const proposal = await proposalOf();
    expect(proposal.status).toBe('APPROVED');
    expect(proposal.closedAt).not.toBeNull();
    expect(proposal.resultEventId).not.toBeNull();
    expect(await statusOfProject()).toBe('APPROVED');
  });

  it('writes the result as an event signed by the system, with the counts', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, NO);
    await castVote(proposalId, authorId, YES);
    await castVote(proposalId, ownerId, YES);

    const proposal = await proposalOf();
    const result = await prisma.event.findUniqueOrThrow({ where: { id: proposal.resultEventId! } });

    expect(result).toMatchObject({ kind: RESULT_KIND, authorId: ARENIUM_USER_ID, communityId });
    expect(result.tags).toEqual([
      ['h', communityId],
      ['e', proposal.eventId]
    ]);
    expect(parseResultContent(result.content)).toMatchObject({
      outcome: 'APPROVED',
      eligible: 4,
      yes: 3,
      no: 1
    });
  });

  it('rejects at once when even all missing Yes could not approve', async () => {
    await castVote(proposalId, aId, NO);
    expect((await proposalOf()).status).toBe('OPEN');

    const result = await castVote(proposalId, bId, NO);

    expect(result).toMatchObject({ success: true, closed: 'REJECTED' });
    expect(await statusOfProject()).toBe('REJECTED');
  });

  it('rejects a tie when everybody has voted', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, YES);
    await castVote(proposalId, authorId, NO);

    // 2 Yes and 1 No with one vote missing: 2 Yes are not more than half of 4, so it stays open.
    expect((await proposalOf()).status).toBe('OPEN');

    expect(await castVote(proposalId, ownerId, NO)).toMatchObject({
      success: true,
      closed: 'REJECTED'
    });
    expect(await statusOfProject()).toBe('REJECTED');
  });

  it('accepts no vote after the voting closed', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, YES);
    await castVote(proposalId, authorId, YES);

    expect(await castVote(proposalId, ownerId, NO)).toEqual({ success: false, reason: 'CLOSED' });
    expect(await prisma.vote.count({ where: { proposalId } })).toBe(3);
  });

  it('closes only once, and the project follows the proposal', async () => {
    // Three Yes at the same moment: exactly one of them closes the voting.
    const results = await Promise.all([
      castVote(proposalId, aId, YES),
      castVote(proposalId, bId, YES),
      castVote(proposalId, authorId, YES),
      castVote(proposalId, ownerId, YES)
    ]);

    expect(results.filter((result) => result.success && result.closed)).toHaveLength(1);
    expect(await prisma.event.count({ where: { communityId, kind: RESULT_KIND } })).toBe(1);

    const proposal = await proposalOf();
    expect(proposal.status).toBe('APPROVED');
    expect(await statusOfProject()).toBe('APPROVED');

    // Whatever got in is counted once, and what arrived after the close was refused.
    const accepted = results.filter((result) => result.success).length;
    expect(await prisma.vote.count({ where: { proposalId } })).toBe(accepted);
    expect(accepted).toBeGreaterThanOrEqual(3);
  });

  it('counts a person who votes twice at the same moment once', async () => {
    const results = await Promise.all([
      castVote(proposalId, aId, YES),
      castVote(proposalId, aId, NO),
      castVote(proposalId, aId, YES)
    ]);

    expect(results.filter((result) => result.success)).toHaveLength(1);
    expect(await prisma.vote.count({ where: { proposalId, userId: aId } })).toBe(1);
  });

  it('keeps the same result for two concurrent decisive votes of different sides', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, NO);

    // 1 Yes, 1 No, 2 missing. One more Yes and one more No at the same time: the first to run
    // decides (a tie closes it as REJECTED, 2 Yes cannot approve), the voting never closes twice.
    await Promise.all([castVote(proposalId, authorId, YES), castVote(proposalId, ownerId, NO)]);

    expect(await prisma.event.count({ where: { communityId, kind: RESULT_KIND } })).toBe(1);
    expect((await proposalOf()).status).toBe('REJECTED');
    expect(await statusOfProject()).toBe('REJECTED');
  });
});

describe('the deadline', () => {
  async function passDeadline() {
    const closesAt = new Date(Date.now() - 60 * 60 * 1000);
    await prisma.proposal.update({ where: { id: proposalId }, data: { closesAt } });

    return closesAt;
  }

  it('expires the proposal when there was no quorum, as of the deadline', async () => {
    await castVote(proposalId, aId, YES);
    const closesAt = await passDeadline();

    const events = await closeDueProposals(communityId);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: RESULT_KIND, authorId: ARENIUM_USER_ID });

    const proposal = await proposalOf();
    expect(proposal.status).toBe('EXPIRED');
    expect(proposal.closedAt?.getTime()).toBe(closesAt.getTime());
    expect(await statusOfProject()).toBe('EXPIRED');
    expect(parseResultContent(events[0].content)).toMatchObject({ outcome: 'EXPIRED', yes: 1 });
  });

  it('approves at the deadline when there was quorum and more Yes than No', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, YES);
    await passDeadline();

    await closeDueProposals(communityId);

    expect((await proposalOf()).status).toBe('APPROVED');
    expect(await statusOfProject()).toBe('APPROVED');
  });

  it('rejects a tie at the deadline', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, NO);
    await passDeadline();

    await closeDueProposals(communityId);

    expect((await proposalOf()).status).toBe('REJECTED');
  });

  it('does not close a voting that is not due, nor close twice', async () => {
    expect(await closeDueProposals(communityId)).toEqual([]);
    expect((await proposalOf()).status).toBe('OPEN');

    await passDeadline();
    const [first, second] = await Promise.all([
      closeDueProposals(communityId),
      closeDueProposals(communityId)
    ]);

    expect(first.length + second.length).toBe(1);
    expect(await prisma.event.count({ where: { communityId, kind: RESULT_KIND } })).toBe(1);
  });

  it('closes the voting when someone tries to vote after the deadline', async () => {
    await passDeadline();

    const result = await castVote(proposalId, aId, YES);

    expect(result).toMatchObject({ success: false, reason: 'CLOSED' });
    expect(result.success === false && result.events).toHaveLength(1);
    expect((await proposalOf()).status).toBe('EXPIRED');
    expect(await prisma.vote.count({ where: { proposalId } })).toBe(0);
  });

  it('does not touch a deleted community', async () => {
    await passDeadline();
    await prisma.community.update({ where: { id: communityId }, data: { deletedAt: new Date() } });

    expect(await closeDueProposals(communityId)).toEqual([]);
  });
});

describe('what the conversation shows', () => {
  it('counts the votes, tells who may vote and what the person voted', async () => {
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, NO);

    const [forA] = await listProposalViews(communityId, aId);
    const [forOutsider] = await listProposalViews(communityId, outsiderId);

    expect(forA).toMatchObject({
      proposalId,
      status: 'OPEN',
      eligible: 4,
      yes: 1,
      no: 1,
      requiredVotes: 2,
      canVote: true,
      myVote: { choice: 'YES' }
    });
    expect(forA.votes).toHaveLength(2);
    expect(forOutsider).toMatchObject({ canVote: false, myVote: null });
  });

  it('has the proposal event the card is drawn from', async () => {
    const [view] = await listProposalViews(communityId, aId);
    const event = await prisma.event.findUniqueOrThrow({ where: { id: view.eventId } });

    expect(event.kind).toBe(PROPOSAL_KIND);
  });
});

describe('the numbers behind the progress bars', () => {
  const numbers = async () => {
    const [view] = await listProposalViews(communityId, aId);
    const { eligible, yes, no, requiredVotes, status } = view;

    return { eligible, yes, no, requiredVotes, status };
  };

  it('comes from the votes and the rules of the voting', async () => {
    expect(await numbers()).toEqual({
      eligible: 4,
      yes: 0,
      no: 0,
      requiredVotes: 2,
      status: 'OPEN'
    });
  });

  it('counts every vote cast at the same moment', async () => {
    await Promise.all([
      castVote(proposalId, aId, YES, communityId),
      castVote(proposalId, bId, NO, communityId)
    ]);

    expect(await numbers()).toMatchObject({ yes: 1, no: 1, status: 'OPEN' });
  });

  it('matches the saved votes when a vote and the closing cross', async () => {
    const afterDeadline = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    await Promise.all([
      castVote(proposalId, aId, YES, communityId),
      closeDueProposals(communityId, afterDeadline)
    ]);

    const { yes, no, status } = await numbers();
    expect(status).not.toBe('OPEN');
    expect(yes + no).toBe(await prisma.vote.count({ where: { proposalId } }));
  });
});

describe('the conversation history', () => {
  it('carries messages, the proposal and the result, but not the votes', async () => {
    await prisma.event.create({
      data: { communityId, authorId: aId, kind: 1, tags: [['h', communityId]], content: 'Oi' }
    });
    await castVote(proposalId, aId, YES);
    await castVote(proposalId, bId, YES);
    await castVote(proposalId, authorId, YES);

    const kinds = (await loadHistory(communityId)).map((event) => event.kind);

    expect(kinds).toEqual([PROPOSAL_KIND, 1, RESULT_KIND]);
  });
});

describe('a voting that the history no longer reaches', () => {
  it('stays on the page data after more than 50 messages', async () => {
    await prisma.event.createMany({
      data: Array.from({ length: 60 }, (_, index) => ({
        communityId,
        authorId: aId,
        kind: 1,
        tags: [['h', communityId]],
        content: `Mensagem ${index}`
      }))
    });

    // The history holds only the last 50 items: the proposal is not among them.
    const history = await loadHistory(communityId);
    expect(history).toHaveLength(50);
    expect(history.some((event) => event.kind === PROPOSAL_KIND)).toBe(false);

    // But the voting is still open and still listed, with the content to draw the card.
    const views = await listProposalViews(communityId, aId);
    const open = views.filter((view) => view.status === 'OPEN');

    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ proposalId, canVote: true });
    expect(open[0].authorId).toBe(authorId);
    expect(JSON.parse(open[0].content)).toMatchObject({ title: 'Voting project' });
  });

  it('lists every open voting, however many closed ones there are', async () => {
    const closedAt = new Date();
    const extras = await Promise.all(
      Array.from({ length: 22 }, async (_, index) => {
        const event = await prisma.event.create({
          data: {
            communityId,
            authorId: authorId,
            kind: PROPOSAL_KIND,
            tags: [['h', communityId]],
            content: JSON.stringify({ index })
          }
        });

        return prisma.proposal.create({
          data: {
            communityId,
            type: 'RULES',
            eventId: event.id,
            rules: (await proposalOf()).rules ?? {},
            // A voting always has voters: openProposal refuses to open one without.
            voters: { create: { userId: ownerId } },
            status: 'REJECTED',
            closesAt: closedAt,
            closedAt
          }
        });
      })
    );

    expect(extras).toHaveLength(22);

    const views = await listProposalViews(communityId, aId);

    expect(views.filter((view) => view.status === 'OPEN')).toHaveLength(1);
    // The closed ones are limited to the latest 20.
    expect(views.filter((view) => view.status !== 'OPEN')).toHaveLength(20);
  });
});
