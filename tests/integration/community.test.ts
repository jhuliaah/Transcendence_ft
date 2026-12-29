// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { createCommunity, getCommunityMembers } from '../../src/lib/server/services/community';
import { RULES_KIND } from '../../src/lib/governance/events';
import { DEFAULT_RULESET, parseRuleset } from '../../src/lib/governance/ruleset';
import { ARENIUM_USER_ID } from '../../src/lib/server/system-user';
import { getCurrentRuleset } from '../../src/lib/server/services/current-ruleset';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

const prisma = getPrisma();

const testEmails = [
  'community-owner@example.com',
  'community-member@example.com',
  'community-outsider@example.com',
  'community-pending@example.com',
  'community-admin@example.com',
  'community-left@example.com'
];

const testCommunityNames = [
  'Integration Community',
  'Default Community',
  'Cascade Community',
  'Service Created Community',
  'Atomicity Community',
  'Public Members Community',
  'Private Members Community',
  'Private Members Access Community',
  'Membership Status Community'
];

beforeEach(async () => {
  await cleanupTestData({
    userEmails: testEmails,
    communityNames: testCommunityNames
  });
});

afterAll(async () => {
  await cleanupTestData({
    userEmails: testEmails,
    communityNames: testCommunityNames
  });

  await prisma.$disconnect();
});

it('creates a community with an active owner', async () => {
  const user = await createTestUser(testEmails[0], 'Community Owner');

  const community = await prisma.community.create({
    data: {
      name: 'Integration Community',
      description: 'Community integration test',
      visibility: 'PRIVATE',
      joinPolicy: 'APPROVAL',
      memberships: {
        create: {
          user: {
            connect: { id: user.id }
          },
          role: 'OWNER',
          status: 'ACTIVE'
        }
      }
    },
    include: {
      memberships: {
        include: {
          user: true
        }
      }
    }
  });

  expect(community.name).toBe('Integration Community');
  expect(community.visibility).toBe('PRIVATE');
  expect(community.joinPolicy).toBe('APPROVAL');

  expect(community.memberships).toHaveLength(1);
  expect(community.memberships[0].role).toBe('OWNER');
  expect(community.memberships[0].status).toBe('ACTIVE');
  expect(community.memberships[0].user.id).toBe(user.id);
});

it('uses the default values for community and membership', async () => {
  const user = await createTestUser(testEmails[0]);

  const community = await prisma.community.create({
    data: {
      name: 'Default Community',
      memberships: {
        create: {
          user: {
            connect: { id: user.id }
          }
        }
      }
    },
    include: {
      memberships: true
    }
  });

  expect(community.visibility).toBe('PUBLIC');
  expect(community.joinPolicy).toBe('OPEN');

  expect(community.memberships[0].role).toBe('MEMBER');
  expect(community.memberships[0].status).toBe('PENDING');
});

it('rejects duplicate memberships for the same user and community', async () => {
  const user = await createTestUser(testEmails[0]);

  const community = await createTestCommunity({
    name: 'Integration Community'
  });

  const membership = {
    userId: user.id,
    communityId: community.id
  };

  await prisma.communityMembership.create({
    data: membership
  });

  await expect(
    prisma.communityMembership.create({
      data: membership
    })
  ).rejects.toMatchObject({
    code: 'P2002'
  });
});

it('rejects memberships referencing a nonexistent user', async () => {
  const community = await createTestCommunity({
    name: 'Integration Community'
  });

  await expect(
    prisma.communityMembership.create({
      data: {
        userId: 'nonexistent-user-id',
        communityId: community.id
      }
    })
  ).rejects.toMatchObject({
    code: 'P2003'
  });
});

it('cascades membership deletion when a community is deleted', async () => {
  const user = await createTestUser(testEmails[0]);

  const community = await createTestCommunity({
    name: 'Cascade Community'
  });

  await createTestMembership({
    userId: user.id,
    communityId: community.id
  });

  await prisma.community.delete({
    where: { id: community.id }
  });

  const memberships = await prisma.communityMembership.findMany({
    where: { communityId: community.id }
  });

  expect(memberships).toHaveLength(0);
});

it('prevents deleting a user who still has a membership', async () => {
  const user = await createTestUser(testEmails[0]);

  const community = await createTestCommunity({
    name: 'Integration Community'
  });

  await createTestMembership({
    userId: user.id,
    communityId: community.id
  });

  await expect(
    prisma.user.delete({
      where: { id: user.id }
    })
  ).rejects.toMatchObject({
    code: 'P2003'
  });

  await expect(
    prisma.community.findUnique({
      where: { id: community.id }
    })
  ).resolves.not.toBeNull();
});

it('creates a community through the service with an active owner', async () => {
  const user = await createTestUser(testEmails[0], 'Community Owner');

  const result = await createCommunity(
    {
      name: 'Service Created Community',
      description: 'Created through the community service',
      visibility: 'PRIVATE',
      joinPolicy: 'APPROVAL'
    },
    user.id
  );

  expect(result.success).toBe(true);

  if (!result.success) {
    throw new Error('Community creation unexpectedly failed');
  }

  const community = await prisma.community.findUnique({
    where: {
      id: result.community.id
    },
    include: {
      memberships: true
    }
  });

  expect(community).not.toBeNull();
  expect(community?.name).toBe('Service Created Community');
  expect(community?.visibility).toBe('PRIVATE');
  expect(community?.joinPolicy).toBe('APPROVAL');
  expect(community?.memberships).toHaveLength(1);

  expect(community?.memberships[0].userId).toBe(user.id);
  expect(community?.memberships[0].role).toBe('OWNER');
  expect(community?.memberships[0].status).toBe('ACTIVE');
});

it('writes the first rules of the community, signed by the system', async () => {
  const user = await createTestUser(testEmails[0], 'Community Owner');
  const rules = { ...DEFAULT_RULESET, approvalPercent: 60, text: 'Sem spam.' };

  const result = await createCommunity(
    { name: 'Service Created Community', visibility: 'PUBLIC', joinPolicy: 'OPEN' },
    user.id,
    rules
  );

  if (!result.success) throw new Error('Community creation unexpectedly failed');

  const events = await prisma.event.findMany({
    where: { communityId: result.community.id, kind: RULES_KIND }
  });

  expect(events).toHaveLength(1);
  expect(events[0].authorId).toBe(ARENIUM_USER_ID);
  expect(parseRuleset(events[0].content)).toEqual(rules);

  // Step 4: what the voting reads is what the creation wrote.
  await expect(getCurrentRuleset(prisma, result.community.id)).resolves.toEqual(rules);
});

it('stores an empty description as null', async () => {
  const user = await createTestUser(testEmails[0]);

  const result = await createCommunity(
    {
      name: 'Service Created Community',
      description: '',
      visibility: 'PUBLIC',
      joinPolicy: 'OPEN'
    },
    user.id
  );

  expect(result.success).toBe(true);

  if (!result.success) {
    throw new Error('Community creation unexpectedly failed');
  }

  const community = await prisma.community.findUnique({
    where: {
      id: result.community.id
    }
  });

  expect(community?.description).toBeNull();
});

it('does not persist the community when owner creation fails', async () => {
  await expect(
    createCommunity(
      {
        name: 'Atomicity Community',
        description: 'This community should not be persisted',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN'
      },
      'nonexistent-user-id'
    )
  ).rejects.toMatchObject({
    code: 'P2003'
  });

  const community = await prisma.community.findFirst({
    where: {
      name: 'Atomicity Community'
    }
  });

  expect(community).toBeNull();
});

it('returns active members of a public community to a non-member', async () => {
  const owner = await createTestUser(testEmails[0], 'Community Owner');
  const outsider = await createTestUser(testEmails[2], 'Community Outsider');

  const community = await createTestCommunity({
    name: 'Public Members Community',
    visibility: 'PUBLIC'
  });

  const joinedAt = new Date('2026-11-01T10:00:00.000Z');

  await createTestMembership({
    userId: owner.id,
    communityId: community.id,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  await prisma.communityMembership.update({
    where: {
      userId_communityId: {
        userId: owner.id,
        communityId: community.id
      }
    },
    data: { joinedAt }
  });

  await prisma.user.update({
    where: { id: owner.id },
    data: { avatarUrl: 'https://example.com/owner.png' }
  });

  const result = await getCommunityMembers(community.id, outsider.id);

  expect(result).toEqual({
    success: true,
    members: [
      {
        id: owner.id,
        name: 'Community Owner',
        avatarUrl: 'https://example.com/owner.png',
        role: 'OWNER',
        joinedAt
      }
    ]
  });
});

it('returns active members of a private community to an active member', async () => {
  const owner = await createTestUser(testEmails[0], 'Community Owner');
  const member = await createTestUser(testEmails[1], 'Community Member');

  const ownerJoinedAt = new Date('2026-01-10T12:00:00.000Z');
  const memberJoinedAt = new Date('2026-02-15T12:00:00.000Z');

  const community = await createTestCommunity({
    name: 'Private Members Community',
    visibility: 'PRIVATE'
  });

  await createTestMembership({
    userId: owner.id,
    communityId: community.id,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  await createTestMembership({
    userId: member.id,
    communityId: community.id,
    role: 'MEMBER',
    status: 'ACTIVE'
  });

  await prisma.communityMembership.update({
    where: {
      userId_communityId: {
        userId: owner.id,
        communityId: community.id
      }
    },
    data: { joinedAt: ownerJoinedAt }
  });

  await prisma.communityMembership.update({
    where: {
      userId_communityId: {
        userId: member.id,
        communityId: community.id
      }
    },
    data: { joinedAt: memberJoinedAt }
  });

  const result = await getCommunityMembers(community.id, member.id);

  expect(result).toMatchObject({
    success: true,
    members: expect.arrayContaining([
      {
        id: owner.id,
        name: 'Community Owner',
        avatarUrl: null,
        role: 'OWNER',
        joinedAt: ownerJoinedAt
      },
      {
        id: member.id,
        name: 'Community Member',
        avatarUrl: null,
        role: 'MEMBER',
        joinedAt: memberJoinedAt
      }
    ])
  });

  if (result.success) {
    expect(result.members).toHaveLength(2);
    expect(result.members.every((item) => item.joinedAt instanceof Date)).toBe(true);
  }
});

it('denies access to a private community when the user is not an active member', async () => {
  const owner = await createTestUser(testEmails[0], 'Community Owner');
  const pendingUser = await createTestUser(testEmails[3], 'Pending User');

  const community = await createTestCommunity({
    name: 'Private Members Access Community',
    visibility: 'PRIVATE'
  });

  await createTestMembership({
    userId: owner.id,
    communityId: community.id,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  await createTestMembership({
    userId: pendingUser.id,
    communityId: community.id,
    status: 'PENDING'
  });

  const result = await getCommunityMembers(community.id, pendingUser.id);

  expect(result).toEqual({
    success: false,
    reason: 'NOT_FOUND'
  });
});

it('returns only active memberships regardless of their other statuses', async () => {
  const owner = await createTestUser(testEmails[0], 'Community Owner');
  const member = await createTestUser(testEmails[1], 'Active Member');
  const pending = await createTestUser(testEmails[3], 'Pending Member');
  const admin = await createTestUser(testEmails[4], 'Rejected Member');
  const left = await createTestUser(testEmails[5], 'Former Member');

  const community = await createTestCommunity({
    name: 'Membership Status Community',
    visibility: 'PUBLIC'
  });

  await createTestMembership({
    userId: owner.id,
    communityId: community.id,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  await createTestMembership({
    userId: member.id,
    communityId: community.id,
    role: 'MEMBER',
    status: 'ACTIVE'
  });

  await createTestMembership({
    userId: pending.id,
    communityId: community.id,
    status: 'PENDING'
  });

  await createTestMembership({
    userId: admin.id,
    communityId: community.id,
    status: 'REJECTED'
  });

  await createTestMembership({
    userId: left.id,
    communityId: community.id,
    status: 'LEFT'
  });

  const result = await getCommunityMembers(community.id, owner.id);

  expect(result).toMatchObject({
    success: true,
    members: expect.arrayContaining([
      expect.objectContaining({ id: owner.id }),
      expect.objectContaining({ id: member.id })
    ])
  });

  if (result.success) {
    expect(result.members).toHaveLength(2);

    expect(result.members.map((item) => item.id).sort()).toEqual([owner.id, member.id].sort());
  }
});
