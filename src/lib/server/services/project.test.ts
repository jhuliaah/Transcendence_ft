import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createProject,
  getProjectForEditing,
  getMyCommunityDrafts,
  updateProject
} from './project';

const {
  transaction,
  membershipFindFirst,
  communityFindFirst,
  projectCreate,
  projectFindUnique,
  projectFindMany,
  projectUpdateMany,
  projectFindUniqueOrThrow,
  lockCommunity
} = vi.hoisted(() => ({
  transaction: vi.fn(),
  membershipFindFirst: vi.fn(),
  communityFindFirst: vi.fn(),
  projectCreate: vi.fn(),
  projectFindUnique: vi.fn(),
  projectFindMany: vi.fn(),
  projectUpdateMany: vi.fn(),
  projectFindUniqueOrThrow: vi.fn(),
  lockCommunity: vi.fn()
}));

vi.mock('./community-lifecycle', () => ({ lockCommunity, lockMembership: vi.fn() }));
// The notices have their own integration tests.
vi.mock('./activity-notification', () => ({ notifyMembers: vi.fn(), notifyUsers: vi.fn() }));

vi.mock('../db', () => ({
  getPrisma: () => ({
    $transaction: transaction,
    project: {
      findUnique: projectFindUnique,
      findMany: projectFindMany
    }
  })
}));

const project = {
  id: 'project-1',
  communityId: 'community-1',
  authorId: 'user-1',
  title: 'Projeto inicial',
  description: 'Descrição inicial',
  status: 'DRAFT' as const
};

const activeMembership = {
  id: 'membership-1'
};

const editingProject = {
  ...project,
  community: {
    name: 'Comunidade',
    deletedAt: null
  }
};

const transactionClient = {
  communityMembership: {
    findFirst: membershipFindFirst
  },
  community: {
    findFirst: communityFindFirst
  },
  project: {
    create: projectCreate,
    findUnique: projectFindUnique,
    updateMany: projectUpdateMany,
    findUniqueOrThrow: projectFindUniqueOrThrow
  }
};

beforeEach(() => {
  vi.clearAllMocks();

  transaction.mockImplementation(async (callback) => callback(transactionClient));

  membershipFindFirst.mockResolvedValue(activeMembership);
  communityFindFirst.mockResolvedValue({ id: 'community-1' });
  projectCreate.mockResolvedValue(project);

  projectFindUnique.mockResolvedValue(editingProject);

  projectUpdateMany.mockResolvedValue({ count: 1 });
  projectFindUniqueOrThrow.mockResolvedValue(project);
  lockCommunity.mockResolvedValue({ state: 'ACTIVE', id: 'community-1', name: 'Comunidade' });
});

describe('createProject', () => {
  it('creates a draft project for an active member', async () => {
    const result = await createProject(
      {
        title: 'Projeto inicial',
        description: 'Descrição inicial'
      },
      'community-1',
      'user-1'
    );

    expect(result).toEqual({
      success: true,
      project
    });

    expect(membershipFindFirst).toHaveBeenCalledWith({
      where: {
        communityId: 'community-1',
        userId: 'user-1',
        status: 'ACTIVE',
        community: {
          deletedAt: null
        }
      },
      select: {
        id: true
      }
    });

    expect(projectCreate).toHaveBeenCalledWith({
      data: {
        communityId: 'community-1',
        authorId: 'user-1',
        title: 'Projeto inicial',
        description: 'Descrição inicial'
      },
      select: {
        id: true,
        communityId: true,
        authorId: true,
        title: true,
        description: true,
        status: true
      }
    });
  });

  it('allows any active membership role to create a project', async () => {
    const result = await createProject(
      {
        title: 'Projeto',
        description: 'Descrição'
      },
      'community-1',
      'user-1'
    );

    expect(result.success).toBe(true);
    expect(projectCreate).toHaveBeenCalledOnce();
  });

  it('rejects invalid input without accessing the database', async () => {
    const result = await createProject(
      {
        title: '   ',
        description: ''
      },
      'community-1',
      'user-1'
    );

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(transaction).not.toHaveBeenCalled();
    expect(projectCreate).not.toHaveBeenCalled();
  });

  it('rejects a title longer than 100 characters', async () => {
    const result = await createProject(
      {
        title: 'a'.repeat(101),
        description: 'Descrição'
      },
      'community-1',
      'user-1'
    );

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a description longer than 2000 characters', async () => {
    const result = await createProject(
      {
        title: 'Projeto',
        description: 'a'.repeat(2001)
      },
      'community-1',
      'user-1'
    );

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects users without an active membership', async () => {
    membershipFindFirst.mockResolvedValue(null);

    const result = await createProject(
      {
        title: 'Projeto',
        description: 'Descrição'
      },
      'community-1',
      'user-1'
    );

    expect(result).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });

    expect(projectCreate).not.toHaveBeenCalled();
  });

  it('rejects nonexistent communities', async () => {
    membershipFindFirst.mockResolvedValue(null);
    communityFindFirst.mockResolvedValue(null);

    const result = await createProject(
      {
        title: 'Projeto',
        description: 'Descrição'
      },
      'community-1',
      'user-1'
    );

    expect(result).toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });

    expect(projectCreate).not.toHaveBeenCalled();
  });

  it('trims title and description before creating the project', async () => {
    await createProject(
      {
        title: '  Projeto  ',
        description: '  Descrição  '
      },
      'community-1',
      'user-1'
    );

    expect(projectCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          communityId: 'community-1',
          authorId: 'user-1',
          title: 'Projeto',
          description: 'Descrição'
        }
      })
    );
  });
});

describe('updateProject', () => {
  const input = {
    title: 'Projeto atualizado',
    description: 'Descrição atualizada'
  };

  it('allows the author to update a draft project', async () => {
    const updatedProject = {
      ...project,
      ...input
    };

    projectFindUniqueOrThrow.mockResolvedValue(updatedProject);

    const result = await updateProject('project-1', 'user-1', input);

    expect(result).toEqual({
      success: true,
      project: updatedProject
    });

    expect(projectUpdateMany).toHaveBeenCalledWith({
      where: {
        id: 'project-1',
        authorId: 'user-1',
        status: 'DRAFT'
      },
      data: input
    });
  });

  it('refuses an author who is no longer an active member, and a removed community', async () => {
    membershipFindFirst.mockResolvedValue(null);

    expect(await updateProject('project-1', 'user-1', input)).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });

    lockCommunity.mockResolvedValue({ state: 'DELETED' });

    expect(await updateProject('project-1', 'user-1', input)).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('rejects invalid input without accessing the database', async () => {
    const result = await updateProject('project-1', 'user-1', {
      title: '',
      description: 'Descrição'
    });

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns not found for a nonexistent project', async () => {
    projectFindUnique.mockResolvedValue(null);

    const result = await updateProject('missing-project', 'user-1', input);

    expect(result).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });

    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('prevents another user from editing the project', async () => {
    projectFindUnique.mockResolvedValue({
      id: 'project-1',
      authorId: 'another-user',
      status: 'DRAFT'
    });

    const result = await updateProject('project-1', 'user-1', input);

    expect(result).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });

    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('prevents editing a project that is not in DRAFT', async () => {
    projectFindUnique.mockResolvedValue({
      id: 'project-1',
      authorId: 'user-1',
      status: 'DRAFT_OTHER'
    });

    const result = await updateProject('project-1', 'user-1', input);

    expect(result).toEqual({
      success: false,
      reason: 'NOT_DRAFT'
    });

    expect(projectUpdateMany).not.toHaveBeenCalled();
  });

  it('returns conflict when the conditional update affects no rows', async () => {
    projectUpdateMany.mockResolvedValue({ count: 0 });

    const result = await updateProject('project-1', 'user-1', input);

    expect(result).toEqual({
      success: false,
      reason: 'CONFLICT'
    });

    expect(projectFindUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('does not update project ownership or status', async () => {
    await updateProject('project-1', 'user-1', input);

    const updateData = projectUpdateMany.mock.calls[0][0].data;

    expect(updateData).toEqual({
      title: input.title,
      description: input.description
    });

    expect(updateData).not.toHaveProperty('authorId');
    expect(updateData).not.toHaveProperty('communityId');
    expect(updateData).not.toHaveProperty('status');
  });
});

describe('getProjectForEditing', () => {
  it('returns a draft project to its author', async () => {
    projectFindUnique.mockResolvedValue(editingProject);

    const result = await getProjectForEditing('project-1', 'user-1');

    expect(result).toEqual({
      success: true,
      project: editingProject
    });
  });

  it('returns not found when the project does not exist', async () => {
    projectFindUnique.mockResolvedValue(null);

    const result = await getProjectForEditing('missing-project', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'NOT_FOUND'
    });
  });

  it('returns not found when the community has been deleted', async () => {
    projectFindUnique.mockResolvedValue({
      ...editingProject,
      community: {
        name: 'Comunidade',
        deletedAt: new Date()
      }
    });

    const result = await getProjectForEditing('project-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'NOT_FOUND'
    });
  });

  it('prevents users other than the author from editing', async () => {
    projectFindUnique.mockResolvedValue(editingProject);

    const result = await getProjectForEditing('project-1', 'another-user');

    expect(result).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
  });

  it('rejects projects that are not in DRAFT', async () => {
    projectFindUnique.mockResolvedValue({
      ...editingProject,
      status: 'DRAFT_OTHER'
    });

    const result = await getProjectForEditing('project-1', 'user-1');

    expect(result).toEqual({
      success: false,
      reason: 'NOT_DRAFT'
    });
  });

  it('checks the project and community fields required by the edit page', async () => {
    await getProjectForEditing('project-1', 'user-1');

    expect(projectFindUnique).toHaveBeenCalledWith({
      where: {
        id: 'project-1'
      },
      select: {
        id: true,
        communityId: true,
        authorId: true,
        title: true,
        description: true,
        status: true,
        communityShare: true,
        community: {
          select: {
            name: true,
            deletedAt: true
          }
        }
      }
    });
  });
});

describe('getMyCommunityDrafts', () => {
  it('returns only the current user drafts from the selected community', async () => {
    const drafts = [
      {
        id: 'project-1',
        title: 'Meu projeto',
        updatedAt: new Date()
      }
    ];

    projectFindMany.mockResolvedValue(drafts);

    const result = await getMyCommunityDrafts('community-1', 'user-1');

    expect(result).toEqual(drafts);

    expect(projectFindMany).toHaveBeenCalledWith({
      where: {
        communityId: 'community-1',
        authorId: 'user-1',
        status: 'DRAFT',
        community: {
          deletedAt: null
        }
      },
      orderBy: {
        updatedAt: 'desc'
      },
      select: {
        id: true,
        title: true,
        updatedAt: true
      }
    });
  });

  it('returns an empty list when the user has no drafts', async () => {
    projectFindMany.mockResolvedValue([]);

    const result = await getMyCommunityDrafts('community-1', 'user-1');

    expect(result).toEqual([]);
  });
});
