import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyVotingOutcome, startProjectExecution, submitProject } from './project';

const {
  transaction,
  projectFindUnique,
  projectFindUniqueOrThrow,
  projectUpdateMany,
  membershipFindFirst,
  lockCommunity,
  recordCommunityEvent
} = vi.hoisted(() => ({
  transaction: vi.fn(),
  projectFindUnique: vi.fn(),
  projectFindUniqueOrThrow: vi.fn(),
  projectUpdateMany: vi.fn(),
  membershipFindFirst: vi.fn(),
  lockCommunity: vi.fn(),
  recordCommunityEvent: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({ $transaction: transaction })
}));
vi.mock('./community-lifecycle', () => ({ lockCommunity }));
vi.mock('./community-event', () => ({ recordCommunityEvent }));

const tx = {
  project: {
    findUnique: projectFindUnique,
    findUniqueOrThrow: projectFindUniqueOrThrow,
    updateMany: projectUpdateMany
  },
  communityMembership: { findFirst: membershipFindFirst }
};

function draft(overrides: Record<string, unknown> = {}) {
  return {
    id: 'project-1',
    communityId: 'community-1',
    authorId: 'author-1',
    status: 'DRAFT',
    title: 'Horta',
    description: 'Plantar juntos',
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
  lockCommunity.mockResolvedValue({ state: 'ACTIVE', id: 'community-1', name: 'Comunidade' });
  recordCommunityEvent.mockResolvedValue({});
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

  it.each(['VOTING', 'APPROVED', 'REJECTED', 'EXECUTION'])(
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
      expect(result.problems?.join(' ')).toContain('title');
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

  it.each(['DRAFT', 'VOTING', 'REJECTED', 'EXECUTION'])(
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

describe('applyVotingOutcome', () => {
  beforeEach(() => {
    projectFindUniqueOrThrow.mockResolvedValue(draft({ status: 'VOTING' }));
  });

  it.each([
    ['APPROVED', 'PROJECT_APPROVED'],
    ['REJECTED', 'PROJECT_REJECTED']
  ] as const)('moves a VOTING project to %s as a system event', async (outcome, eventType) => {
    const result = await applyVotingOutcome('project-1', outcome);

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

  it('does not need the author or an active membership', async () => {
    membershipFindFirst.mockResolvedValue(null);

    expect((await applyVotingOutcome('project-1', 'APPROVED')).success).toBe(true);
    expect(membershipFindFirst).not.toHaveBeenCalled();
  });

  it.each(['DRAFT', 'APPROVED', 'REJECTED', 'EXECUTION'])(
    'refuses a project that is %s',
    async (status) => {
      projectFindUniqueOrThrow.mockResolvedValue(draft({ status }));

      expect(await applyVotingOutcome('project-1', 'APPROVED')).toEqual({
        success: false,
        reason: 'INVALID_STATE'
      });
    }
  );

  it('does not decide twice: a concurrent decision gives a conflict', async () => {
    projectUpdateMany.mockResolvedValue({ count: 0 });

    expect(await applyVotingOutcome('project-1', 'REJECTED')).toEqual({
      success: false,
      reason: 'CONFLICT'
    });
  });
});
