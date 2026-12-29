import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addProjectTask,
  listProjectTasks,
  removeProjectTask,
  setProjectCommunityShare,
  updateProjectTask
} from './project-task';

const {
  transaction,
  projectFindUnique,
  projectFindUniqueOrThrow,
  projectUpdate,
  membershipFindFirst,
  taskCount,
  taskCreate,
  taskUpdateMany,
  taskDeleteMany,
  taskFindUniqueOrThrow,
  taskFindMany,
  queryRaw,
  lockCommunity
} = vi.hoisted(() => ({
  transaction: vi.fn(),
  projectFindUnique: vi.fn(),
  projectFindUniqueOrThrow: vi.fn(),
  projectUpdate: vi.fn(),
  membershipFindFirst: vi.fn(),
  taskCount: vi.fn(),
  taskCreate: vi.fn(),
  taskUpdateMany: vi.fn(),
  taskDeleteMany: vi.fn(),
  taskFindUniqueOrThrow: vi.fn(),
  taskFindMany: vi.fn(),
  queryRaw: vi.fn(),
  lockCommunity: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({ $transaction: transaction, projectTask: { findMany: taskFindMany } })
}));
vi.mock('./community-lifecycle', () => ({ lockCommunity, lockMembership: vi.fn() }));
// The notices have their own integration tests.
vi.mock('./activity-notification', () => ({ notifyMembers: vi.fn(), notifyUsers: vi.fn() }));

const tx = {
  project: {
    findUnique: projectFindUnique,
    findUniqueOrThrow: projectFindUniqueOrThrow,
    update: projectUpdate
  },
  communityMembership: { findFirst: membershipFindFirst },
  projectTask: {
    count: taskCount,
    create: taskCreate,
    updateMany: taskUpdateMany,
    deleteMany: taskDeleteMany,
    findUniqueOrThrow: taskFindUniqueOrThrow
  },
  $queryRaw: queryRaw
};

const input = {
  title: 'Backend',
  description: 'API e banco',
  stack: 'Node, PostgreSQL',
  capacity: '3',
  percent: '40'
};

const stored = {
  id: 'task-1',
  projectId: 'project-1',
  title: 'Backend',
  description: 'API e banco',
  stack: 'Node, PostgreSQL',
  capacity: 3,
  percent: 40
};

beforeEach(() => {
  vi.clearAllMocks();
  transaction.mockImplementation(async (callback) => callback(tx));
  projectFindUnique.mockResolvedValue({ communityId: 'community-1', authorId: 'author-1' });
  projectFindUniqueOrThrow.mockResolvedValue({ status: 'DRAFT' });
  membershipFindFirst.mockResolvedValue({ id: 'membership-1' });
  lockCommunity.mockResolvedValue({ state: 'ACTIVE', id: 'community-1', name: 'Comunidade' });
  queryRaw.mockResolvedValue([]);
  taskCount.mockResolvedValue(0);
  taskCreate.mockResolvedValue(stored);
  taskUpdateMany.mockResolvedValue({ count: 1 });
  taskDeleteMany.mockResolvedValue({ count: 1 });
  taskFindUniqueOrThrow.mockResolvedValue(stored);
  projectUpdate.mockResolvedValue({});
});

// The guard is shared by the three writes, so each reason is proven once per write.
const writes = {
  add: (overrides: { userId?: string; communityId?: string } = {}) =>
    addProjectTask('project-1', overrides.userId ?? 'author-1', input, overrides.communityId),
  update: (overrides: { userId?: string; communityId?: string } = {}) =>
    updateProjectTask(
      'project-1',
      'task-1',
      overrides.userId ?? 'author-1',
      input,
      overrides.communityId
    ),
  remove: (overrides: { userId?: string; communityId?: string } = {}) =>
    removeProjectTask('project-1', 'task-1', overrides.userId ?? 'author-1', overrides.communityId),
  share: (overrides: { userId?: string; communityId?: string } = {}) =>
    setProjectCommunityShare(
      'project-1',
      overrides.userId ?? 'author-1',
      { communityShare: '15' },
      overrides.communityId
    )
};

describe.each(Object.entries(writes))('%s guard', (_name, write) => {
  it('refuses a project that does not exist', async () => {
    projectFindUnique.mockResolvedValue(null);

    expect(await write()).toEqual({ success: false, reason: 'PROJECT_NOT_FOUND' });
  });

  it('refuses a project of another community than the one in the URL', async () => {
    expect(await write({ communityId: 'other-community' })).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
  });

  it('refuses anyone who is not the author', async () => {
    expect(await write({ userId: 'someone-else' })).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
    expect(taskCreate).not.toHaveBeenCalled();
    expect(taskUpdateMany).not.toHaveBeenCalled();
    expect(taskDeleteMany).not.toHaveBeenCalled();
  });

  it('refuses a deleted community', async () => {
    lockCommunity.mockResolvedValue({ state: 'DELETED' });

    expect(await write()).toEqual({ success: false, reason: 'PROJECT_NOT_FOUND' });
  });

  it('refuses an author who is no longer an active member', async () => {
    membershipFindFirst.mockResolvedValue(null);

    expect(await write()).toEqual({ success: false, reason: 'NOT_ACTIVE_MEMBER' });
  });

  it.each(['VOTING', 'APPROVED', 'REJECTED', 'EXECUTION'])(
    'refuses a project that is %s',
    async (status) => {
      projectFindUniqueOrThrow.mockResolvedValue({ status });

      expect(await write()).toEqual({ success: false, reason: 'NOT_DRAFT' });
      expect(taskCreate).not.toHaveBeenCalled();
      expect(taskUpdateMany).not.toHaveBeenCalled();
      expect(taskDeleteMany).not.toHaveBeenCalled();
    }
  );

  it('locks the project row before it reads the status', async () => {
    await write();

    expect(queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      projectFindUniqueOrThrow.mock.invocationCallOrder[0]
    );
  });
});

describe('addProjectTask', () => {
  it('creates the task with the numbers converted', async () => {
    const result = await addProjectTask('project-1', 'author-1', input);

    expect(result).toEqual({ success: true, task: stored });
    expect(taskCreate).toHaveBeenCalledWith({
      data: {
        projectId: 'project-1',
        title: 'Backend',
        description: 'API e banco',
        stack: 'Node, PostgreSQL',
        capacity: 3,
        percent: 40
      },
      select: expect.any(Object)
    });
  });

  it.each([
    ['capacity', '0'],
    ['capacity', '1.5'],
    ['percent', '0'],
    ['percent', '101'],
    ['title', ' '],
    ['stack', '']
  ])('refuses an invalid %s (%j) without touching the database', async (field, value) => {
    const result = await addProjectTask('project-1', 'author-1', { ...input, [field]: value });

    expect(result).toEqual({ success: false, reason: 'INVALID_INPUT' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('refuses a task beyond the limit', async () => {
    taskCount.mockResolvedValue(20);

    expect(await addProjectTask('project-1', 'author-1', input)).toEqual({
      success: false,
      reason: 'TOO_MANY_TASKS'
    });
    expect(taskCreate).not.toHaveBeenCalled();
  });
});

describe('updateProjectTask', () => {
  it('updates only a task of this project', async () => {
    const result = await updateProjectTask('project-1', 'task-1', 'author-1', input);

    expect(result).toEqual({ success: true, task: stored });
    expect(taskUpdateMany).toHaveBeenCalledWith({
      where: { id: 'task-1', projectId: 'project-1' },
      data: expect.objectContaining({ capacity: 3, percent: 40 })
    });
  });

  it('reports a task that is not in this project', async () => {
    taskUpdateMany.mockResolvedValue({ count: 0 });

    expect(await updateProjectTask('project-1', 'foreign', 'author-1', input)).toEqual({
      success: false,
      reason: 'TASK_NOT_FOUND'
    });
  });

  it('refuses invalid input without touching the database', async () => {
    expect(
      await updateProjectTask('project-1', 'task-1', 'author-1', { ...input, percent: '0' })
    ).toEqual({ success: false, reason: 'INVALID_INPUT' });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('removeProjectTask', () => {
  it('removes only a task of this project', async () => {
    expect(await removeProjectTask('project-1', 'task-1', 'author-1')).toEqual({ success: true });
    expect(taskDeleteMany).toHaveBeenCalledWith({
      where: { id: 'task-1', projectId: 'project-1' }
    });
  });

  it('reports a task that is not in this project', async () => {
    taskDeleteMany.mockResolvedValue({ count: 0 });

    expect(await removeProjectTask('project-1', 'foreign', 'author-1')).toEqual({
      success: false,
      reason: 'TASK_NOT_FOUND'
    });
  });
});

describe('setProjectCommunityShare', () => {
  it('saves the share of the community', async () => {
    expect(
      await setProjectCommunityShare(
        'project-1',
        'author-1',
        { communityShare: '15' },
        'community-1'
      )
    ).toEqual({ success: true, communityShare: 15 });
    expect(projectUpdate).toHaveBeenCalledWith({
      where: { id: 'project-1' },
      data: { communityShare: 15 }
    });
  });

  it('accepts 0', async () => {
    expect(
      (await setProjectCommunityShare('project-1', 'author-1', { communityShare: '0' })).success
    ).toBe(true);
  });

  it.each(['', '-1', '101', '1.5', 'abc'])('refuses %j', async (value) => {
    expect(
      await setProjectCommunityShare('project-1', 'author-1', { communityShare: value })
    ).toEqual({ success: false, reason: 'INVALID_INPUT' });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('listProjectTasks', () => {
  it('lists the tasks in the order they were created', async () => {
    taskFindMany.mockResolvedValue([stored]);

    expect(await listProjectTasks('project-1')).toEqual([stored]);
    expect(taskFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: 'project-1' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
      })
    );
  });
});
