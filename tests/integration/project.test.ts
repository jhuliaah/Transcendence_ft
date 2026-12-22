// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import {
  createProject,
  getProjectForEditing,
  getMyCommunityDrafts,
  updateProject
} from '../../src/lib/server/services/project';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

const prisma = getPrisma();

const testEmails = [
  'project-owner@example.com',
  'project-admin@example.com',
  'project-member@example.com',
  'project-pending@example.com',
  'project-left@example.com',
  'project-outsider@example.com'
];

const testCommunityNames = ['Project Integration Community'];

let communityId: string;
let ownerId: string;
let adminId: string;
let memberId: string;
let pendingId: string;
let leftId: string;
let outsiderId: string;

async function createDraft(authorId: string) {
  const result = await createProject(
    {
      title: 'Integration project',
      description: 'Project description'
    },
    communityId,
    authorId
  );

  if (!result.success) {
    throw new Error(`Could not create test project: ${result.reason}`);
  }

  return result.project;
}

beforeEach(async () => {
  await cleanupTestData({
    userEmails: testEmails,
    communityNames: testCommunityNames
  });

  const [owner, admin, member, pending, left, outsider] = await Promise.all([
    createTestUser(testEmails[0], 'Project Owner'),
    createTestUser(testEmails[1], 'Project Admin'),
    createTestUser(testEmails[2], 'Project Member'),
    createTestUser(testEmails[3], 'Project Pending'),
    createTestUser(testEmails[4], 'Project Left'),
    createTestUser(testEmails[5], 'Project Outsider')
  ]);

  ownerId = owner.id;
  adminId = admin.id;
  memberId = member.id;
  pendingId = pending.id;
  leftId = left.id;
  outsiderId = outsider.id;

  const community = await createTestCommunity({
    name: testCommunityNames[0]
  });

  communityId = community.id;

  await Promise.all([
    createTestMembership({
      userId: ownerId,
      communityId,
      role: 'OWNER',
      status: 'ACTIVE'
    }),
    createTestMembership({
      userId: adminId,
      communityId,
      role: 'ADMIN',
      status: 'ACTIVE'
    }),
    createTestMembership({
      userId: memberId,
      communityId,
      role: 'MEMBER',
      status: 'ACTIVE'
    }),
    createTestMembership({
      userId: pendingId,
      communityId,
      status: 'PENDING'
    }),
    createTestMembership({
      userId: leftId,
      communityId,
      status: 'LEFT'
    })
  ]);
});

afterAll(async () => {
  await cleanupTestData({
    userEmails: testEmails,
    communityNames: testCommunityNames
  });

  await prisma.$disconnect();
});

describe('project integration', () => {
  it.each([
    ['OWNER', () => ownerId],
    ['ADMIN', () => adminId],
    ['MEMBER', () => memberId]
  ])('allows an active %s to create a project', async (_role, getUserId) => {
    const result = await createProject(
      {
        title: '  Community project  ',
        description: '  A project description  '
      },
      communityId,
      getUserId()
    );

    expect(result.success).toBe(true);

    if (!result.success) return;

    expect(result.project).toMatchObject({
      communityId,
      authorId: getUserId(),
      title: 'Community project',
      description: 'A project description',
      status: 'DRAFT'
    });

    const persisted = await prisma.project.findUnique({
      where: { id: result.project.id }
    });

    expect(persisted).toMatchObject({
      communityId,
      authorId: getUserId(),
      title: 'Community project',
      description: 'A project description',
      status: 'DRAFT'
    });
  });

  it.each([
    ['pending member', () => pendingId],
    ['former member', () => leftId],
    ['non-member', () => outsiderId]
  ])('rejects project creation by a %s', async (_description, getUserId) => {
    const result = await createProject(
      {
        title: 'Unauthorized project',
        description: 'This should not be persisted'
      },
      communityId,
      getUserId()
    );

    expect(result).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });

    expect(await prisma.project.count({ where: { communityId } })).toBe(0);
  });

  it('rejects invalid input without persisting a project', async () => {
    const result = await createProject(
      {
        title: '   ',
        description: 'Description'
      },
      communityId,
      memberId
    );

    expect(result).toEqual({
      success: false,
      reason: 'INVALID_INPUT'
    });

    expect(await prisma.project.count({ where: { communityId } })).toBe(0);
  });

  it('persists title and description changes made by the author', async () => {
    const project = await createDraft(memberId);

    const result = await updateProject(project.id, memberId, {
      title: 'Updated title',
      description: 'Updated description'
    });

    expect(result.success).toBe(true);

    const persisted = await prisma.project.findUnique({
      where: { id: project.id }
    });

    expect(persisted).toMatchObject({
      title: 'Updated title',
      description: 'Updated description',
      status: 'DRAFT',
      authorId: memberId,
      communityId
    });
  });

  it('rejects edits by someone other than the author', async () => {
    const project = await createDraft(memberId);

    const result = await updateProject(project.id, outsiderId, {
      title: 'Unauthorized edit',
      description: 'Should not be saved'
    });

    expect(result).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });

    const persisted = await prisma.project.findUniqueOrThrow({
      where: { id: project.id }
    });

    expect(persisted.title).toBe('Integration project');
    expect(persisted.description).toBe('Project description');
  });

  it('returns project data for editing only to its author', async () => {
    const project = await createDraft(memberId);

    const result = await getProjectForEditing(project.id, memberId);

    expect(result.success).toBe(true);

    if (!result.success) return;

    expect(result.project).toMatchObject({
      id: project.id,
      communityId,
      authorId: memberId,
      status: 'DRAFT',
      community: {
        name: testCommunityNames[0],
        deletedAt: null
      }
    });
  });

  it('does not expose editing data to another user', async () => {
    const project = await createDraft(memberId);

    const result = await getProjectForEditing(project.id, outsiderId);

    expect(result).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });
  });

  it('returns not found for a project that does not exist', async () => {
    const result = await getProjectForEditing('nonexistent-project', memberId);

    expect(result).toEqual({
      success: false,
      reason: 'NOT_FOUND'
    });
  });

  it('lists only the current user drafts from the selected community', async () => {
    const ownDraft = await createDraft(memberId);
    const anotherMemberDraft = await createDraft(ownerId);

    const drafts = await getMyCommunityDrafts(communityId, memberId);

    expect(drafts).toHaveLength(1);

    expect(drafts[0]).toMatchObject({
      id: ownDraft.id,
      title: ownDraft.title
    });

    expect(drafts[0].id).not.toBe(anotherMemberDraft.id);
  });

  it('does not list drafts from another community', async () => {
    const ownDraft = await createDraft(memberId);

    const otherCommunity = await createTestCommunity({
      name: 'Another Project Community'
    });

    await createTestMembership({
      userId: memberId,
      communityId: otherCommunity.id,
      role: 'MEMBER',
      status: 'ACTIVE'
    });

    const drafts = await getMyCommunityDrafts(otherCommunity.id, memberId);

    expect(drafts).toHaveLength(0);

    expect(ownDraft.communityId).toBe(communityId);
  });
});
