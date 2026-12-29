import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyProjectResult, startProjectExecution, submitProject } from './project';
import { NoEligibleVotersError } from './proposal';

const {
  transaction,
  projectFindUnique,
  projectFindUniqueOrThrow,
  projectUpdateMany,
  membershipFindFirst,
  taskFindMany,
  queryRaw,
  lockCommunity,
  recordCommunityEvent,
  openProposal,
  getCurrentRuleset
} = vi.hoisted(() => ({
  transaction: vi.fn(),
  projectFindUnique: vi.fn(),
  projectFindUniqueOrThrow: vi.fn(),
  projectUpdateMany: vi.fn(),
  membershipFindFirst: vi.fn(),
  taskFindMany: vi.fn(),
  queryRaw: vi.fn(),
  lockCommunity: vi.fn(),
  recordCommunityEvent: vi.fn(),
  openProposal: vi.fn(),
  getCurrentRuleset: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({ $transaction: transaction })
}));
vi.mock('./community-lifecycle', () => ({ lockCommunity, lockMembership: vi.fn() }));
// The notices have their own integration tests.
vi.mock('./activity-notification', () => ({ notifyMembers: vi.fn(), notifyUsers: vi.fn() }));
vi.mock('./community-event', () => ({ recordCommunityEvent }));
vi.mock('./current-ruleset', () => ({ getCurrentRuleset }));
vi.mock('./proposal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./proposal')>()),
  openProposal
}));

function task(title: string, percent: number) {
  return { title, description: `${title} work`, stack: 'Node', capacity: 2, percent };
}

const TASKS = [task('Canteiros', 60), task('Rega', 40)];

const RULESET = {
  quorumPercent: 50,
  approvalPercent: 50,
  votingDays: 7,
  minCommunityShare: 0,
  whoCanVote: 'ALL_MEMBERS',
  minMemberDays: 0,
  text: ''
};

const tx = {
  project: {
    findUnique: projectFindUnique,
    findUniqueOrThrow: projectFindUniqueOrThrow,
    updateMany: projectUpdateMany
  },
  projectTask: { findMany: taskFindMany },
  communityMembership: { findFirst: membershipFindFirst },
  $queryRaw: queryRaw
};

function draft(overrides: Record<string, unknown> = {}) {
  return {
    id: 'project-1',
    communityId: 'community-1',
    authorId: 'author-1',
    status: 'DRAFT',
    title: 'Horta',
    description: 'Plantar juntos',
    communityShare: 0,
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  transaction.mockImplementation(async (callback) => callback(tx));
  projectFindUnique.mockResolvedValue(draft());
  projectFindUniqueOrThrow.mockResolvedValue(draft());
  projectUpdateMany.mockResolvedValue({ count: 1 });
  membershipFindFirst.mockResolvedValue({ id: 'membership-1' });
  taskFindMany.mockResolvedValue(TASKS);
  queryRaw.mockResolvedValue([]);
  lockCommunity.mockResolvedValue({ state: 'ACTIVE', id: 'community-1', name: 'Comunidade' });
  recordCommunityEvent.mockResolvedValue({});
  getCurrentRuleset.mockResolvedValue(RULESET);
  openProposal.mockResolvedValue({ proposalId: 'proposal-1' });
});

describe('submitProject', () => {
  it('moves the author draft to VOTING and records the event', async () => {
    const result = await submitProject('project-1', 'author-1');

    expect(result).toEqual({
      success: true,
      project: { id: 'project-1', communityId: 'community-1', status: 'VOTING' }
    });
    expect(projectUpdateMany).toHaveBeenCalledWith({
      where: { id: 'project-1', status: 'DRAFT' },
      data: { status: 'VOTING' }
    });
    expect(recordCommunityEvent).toHaveBeenCalledWith(tx, {
      communityId: 'community-1',
      actorId: 'author-1',
      type: 'PROJECT_SUBMITTED',
      entityType: 'PROJECT',
      entityId: 'project-1',
      payload: { from: 'DRAFT', to: 'VOTING' }
    });
  });

  it('locks the community before changing anything', async () => {
    await submitProject('project-1', 'author-1');

    expect(lockCommunity).toHaveBeenCalledWith(tx, 'community-1', 'SHARE');
    expect(lockCommunity.mock.invocationCallOrder[0]).toBeLessThan(
      projectUpdateMany.mock.invocationCallOrder[0]
    );
  });

  it('opens the voting in the same transaction, with a copy of the project and the rules', async () => {
    await submitProject('project-1', 'author-1');

    expect(getCurrentRuleset).toHaveBeenCalledWith(tx, 'community-1');
    expect(openProposal).toHaveBeenCalledWith(tx, {
      communityId: 'community-1',
      authorId: 'author-1',
      projectId: 'project-1',
      ruleset: RULESET,
      body: {
        type: 'project',
        projectId: 'project-1',
        title: 'Horta',
        description: 'Plantar juntos',
        communityShare: 0,
        tasks: [
          {
            title: 'Canteiros',
            description: 'Canteiros work',
            stack: 'Node',
            capacity: 2,
            share: 60
          },
          { title: 'Rega', description: 'Rega work', stack: 'Node', capacity: 2, share: 40 }
        ]
      }
    });
    // The status changed first, then the voting opened: both inside the same transaction.
    expect(projectUpdateMany.mock.invocationCallOrder[0]).toBeLessThan(
      openProposal.mock.invocationCallOrder[0]
    );
  });

  it('puts the community share in the copy and counts it in the 100%', async () => {
    projectFindUniqueOrThrow.mockResolvedValue(draft({ communityShare: 15 }));
    taskFindMany.mockResolvedValue([task('Canteiros', 85)]);

    expect((await submitProject('project-1', 'author-1')).success).toBe(true);
    expect(openProposal).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        body: expect.objectContaining({
          communityShare: 15,
          tasks: [expect.objectContaining({ title: 'Canteiros', share: 85 })]
        })
      })
    );
  });

  it('refuses a community share below the minimum of the community rules', async () => {
    getCurrentRuleset.mockResolvedValue({ ...RULESET, minCommunityShare: 10 });
    projectFindUniqueOrThrow.mockResolvedValue(draft({ communityShare: 5 }));
    taskFindMany.mockResolvedValue([task('Canteiros', 95)]);

    const result = await submitProject('project-1', 'author-1');

    expect(result).toMatchObject({ success: false, reason: 'INVALID_PROJECT' });
    expect(openProposal).not.toHaveBeenCalled();
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('does not open a voting when a check fails', async () => {
    projectFindUniqueOrThrow.mockResolvedValue(draft({ title: ' ' }));

    await submitProject('project-1', 'author-1');

    expect(openProposal).not.toHaveBeenCalled();
  });

  it('reports NO_ELIGIBLE_VOTERS when nobody may vote, so the transaction is undone', async () => {
    openProposal.mockRejectedValue(new NoEligibleVotersError());

    expect(await submitProject('project-1', 'author-1')).toEqual({
      success: false,
      reason: 'NO_ELIGIBLE_VOTERS'
    });
  });

  it('does not swallow other failures when opening the voting', async () => {
    openProposal.mockRejectedValue(new Error('database down'));

    await expect(submitProject('project-1', 'author-1')).rejects.toThrow('database down');
  });

  it('locks the project row before reading the tasks and moving it', async () => {
    await submitProject('project-1', 'author-1');

    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      taskFindMany.mock.invocationCallOrder[0]
    );
    expect(taskFindMany.mock.invocationCallOrder[0]).toBeLessThan(
      projectUpdateMany.mock.invocationCallOrder[0]
    );
  });

  it('refuses a project without tasks', async () => {
    taskFindMany.mockResolvedValue([]);

    const result = await submitProject('project-1', 'author-1');

    expect(result).toMatchObject({ success: false, reason: 'INVALID_PROJECT' });
    expect(projectUpdateMany).not.toHaveBeenCalled();
    expect(recordCommunityEvent).not.toHaveBeenCalled();
  });

  it.each([[[task('A', 99)]], [[task('A', 50), task('B', 51)]]])(
    'refuses percentages that do not add up to 100',
    async (tasks) => {
      taskFindMany.mockResolvedValue(tasks);

      const result = await submitProject('project-1', 'author-1');

      expect(result).toMatchObject({ success: false, reason: 'INVALID_PROJECT' });
      expect(projectUpdateMany).not.toHaveBeenCalled();
    }
  );

  it('returns PROJECT_NOT_FOUND when the project does not exist', async () => {
    projectFindUnique.mockResolvedValue(null);

    expect(await submitProject('missing', 'author-1')).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('hides a project that belongs to another community than the one in the URL', async () => {
    expect(await submitProject('project-1', 'author-1', 'other-community')).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('accepts the project when the community in the URL matches', async () => {
    expect((await submitProject('project-1', 'author-1', 'community-1')).success).toBe(true);
  });

  it('refuses anyone who is not the author', async () => {
    expect(await submitProject('project-1', 'someone-else')).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
    expect(recordCommunityEvent).not.toHaveBeenCalled();
  });

  it('treats a deleted community as not found', async () => {
    lockCommunity.mockResolvedValue({ state: 'DELETED' });

    expect(await submitProject('project-1', 'author-1')).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('refuses an author who is no longer an active member', async () => {
    membershipFindFirst.mockResolvedValue(null);

    expect(await submitProject('project-1', 'author-1')).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it.each(['VOTING', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTION'])(
    'refuses a project that is already %s',
    async (status) => {
      projectFindUniqueOrThrow.mockResolvedValue(draft({ status }));

      expect(await submitProject('project-1', 'author-1')).toEqual({
        success: false,
        reason: 'INVALID_STATE'
      });
      expect(projectUpdateMany).not.toHaveBeenCalled();
    }
  );

  it('refuses a draft that fails the submission checks and keeps it untouched', async () => {
    projectFindUniqueOrThrow.mockResolvedValue(draft({ title: '   ' }));

    const result = await submitProject('project-1', 'author-1');

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.reason).toBe('INVALID_PROJECT');
      expect(result.problems).toContain('Informe o título do projeto.');
    }
    expect(projectUpdateMany).not.toHaveBeenCalled();
    expect(recordCommunityEvent).not.toHaveBeenCalled();
  });

  it('reports a conflict when another request changed the project first', async () => {
    projectUpdateMany.mockResolvedValue({ count: 0 });

    expect(await submitProject('project-1', 'author-1')).toEqual({
      success: false,
      reason: 'CONFLICT'
    });
    expect(recordCommunityEvent).not.toHaveBeenCalled();
  });

  it('does not swallow an event failure, so the transaction rolls back', async () => {
    recordCommunityEvent.mockRejectedValue(new Error('event failed'));

    await expect(submitProject('project-1', 'author-1')).rejects.toThrow('event failed');
  });
});

describe('startProjectExecution', () => {
  beforeEach(() => {
    projectFindUniqueOrThrow.mockResolvedValue(draft({ status: 'APPROVED' }));
  });

  it('moves the approved project to EXECUTION for its author', async () => {
    const result = await startProjectExecution('project-1', 'author-1');

    expect(result).toEqual({
      success: true,
      project: { id: 'project-1', communityId: 'community-1', status: 'EXECUTION' }
    });
    expect(projectUpdateMany).toHaveBeenCalledWith({
      where: { id: 'project-1', status: 'APPROVED' },
      data: { status: 'EXECUTION' }
    });
    expect(recordCommunityEvent).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ type: 'PROJECT_EXECUTION_STARTED', actorId: 'author-1' })
    );
  });

  it('does not let an owner or admin start the execution', async () => {
    expect(await startProjectExecution('project-1', 'owner-1')).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it.each(['DRAFT', 'VOTING', 'REJECTED', 'EXPIRED', 'EXECUTION'])(
    'refuses a project that is %s',
    async (status) => {
      projectFindUniqueOrThrow.mockResolvedValue(draft({ status }));

      expect(await startProjectExecution('project-1', 'author-1')).toEqual({
        success: false,
        reason: 'INVALID_STATE'
      });
    }
  );
});

describe('applyProjectResult', () => {
  beforeEach(() => {
    projectFindUniqueOrThrow.mockResolvedValue(draft({ status: 'VOTING' }));
  });

  it.each([
    ['APPROVED', 'PROJECT_APPROVED'],
    ['REJECTED', 'PROJECT_REJECTED'],
    ['EXPIRED', 'PROJECT_EXPIRED']
  ] as const)('moves a VOTING project to %s as a system event', async (outcome, eventType) => {
    const result = await applyProjectResult(tx as never, 'project-1', outcome);

    expect(result).toEqual({
      success: true,
      project: { id: 'project-1', communityId: 'community-1', status: outcome }
    });
    expect(recordCommunityEvent).toHaveBeenCalledWith(tx, {
      communityId: 'community-1',
      actorId: null,
      type: eventType,
      entityType: 'PROJECT',
      entityId: 'project-1',
      payload: { from: 'VOTING', to: outcome }
    });
  });

  it('runs inside the transaction of the caller', async () => {
    await applyProjectResult(tx as never, 'project-1', 'APPROVED');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not need the author or an active membership', async () => {
    membershipFindFirst.mockResolvedValue(null);

    expect((await applyProjectResult(tx as never, 'project-1', 'APPROVED')).success).toBe(true);
    expect(membershipFindFirst).not.toHaveBeenCalled();
  });

  it.each(['DRAFT', 'APPROVED', 'REJECTED', 'EXPIRED', 'EXECUTION'])(
    'refuses a project that is %s',
    async (status) => {
      projectFindUniqueOrThrow.mockResolvedValue(draft({ status }));

      expect(await applyProjectResult(tx as never, 'project-1', 'APPROVED')).toEqual({
        success: false,
        reason: 'INVALID_STATE'
      });
    }
  );

  it('does not decide twice: a concurrent decision gives a conflict', async () => {
    projectUpdateMany.mockResolvedValue({ count: 0 });

    expect(await applyProjectResult(tx as never, 'project-1', 'REJECTED')).toEqual({
      success: false,
      reason: 'CONFLICT'
    });
  });
});
