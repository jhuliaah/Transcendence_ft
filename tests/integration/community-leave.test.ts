// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';

import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();

const testEmails = [
  'leave-owner@example.com',
  'leave-second-owner@example.com',
  'leave-admin@example.com',
  'leave-member@example.com',
  'leave-outsider@example.com'
];

const testCommunityName = 'Community Leave Integration Test';

async function createFixture() {
  const [owner, secondOwner, admin, member, outsider] = await Promise.all(
    testEmails.map((email) => createTestUser(email))
  );

  const community = await createTestCommunity({
    name: testCommunityName
  });

  await Promise.all([
    createTestMembership({
      userId: owner.id,
      communityId: community.id,
      role: 'OWNER',
      status: 'ACTIVE'
    }),
    createTestMembership({
      userId: admin.id,
      communityId: community.id,
      role: 'ADMIN',
      status: 'ACTIVE'
    }),
    createTestMembership({
      userId: member.id,
      communityId: community.id,
      role: 'MEMBER',
      status: 'ACTIVE'
    })
  ]);

  return {
    owner,
    secondOwner,
    admin,
    member,
    outsider,
    community
  };
}

beforeEach(async () => {
  await cleanupTestData({
    userEmails: testEmails,
    communityNames: [testCommunityName]
  });
});

afterAll(async () => {
  await cleanupTestData({
    userEmails: testEmails,
    communityNames: [testCommunityName]
  });

  await prisma.$disconnect();
});

it('allows an active member to leave and preserves membership history', async () => {
  const fixture = await createFixture();

  const membershipBefore = await prisma.communityMembership.findUniqueOrThrow({
    where: {
      userId_communityId: {
        userId: fixture.member.id,
        communityId: fixture.community.id
      }
    }
  });

  const result = await leaveCommunity(fixture.community.id, fixture.member.id);

  expect(result).toEqual({ success: true });

  const membershipAfter = await prisma.communityMembership.findUnique({
    where: {
      userId_communityId: {
        userId: fixture.member.id,
        communityId: fixture.community.id
      }
    }
  });

  expect(membershipAfter).not.toBeNull();
  expect(membershipAfter?.id).toBe(membershipBefore.id);
  expect(membershipAfter?.createdAt).toEqual(membershipBefore.createdAt);
  expect(membershipAfter?.status).toBe('LEFT');
  expect(membershipAfter?.joinedAt).toBeNull();
  expect(membershipAfter?.role).toBe('MEMBER');
});

it('allows an active admin to leave', async () => {
  const fixture = await createFixture();

  const result = await leaveCommunity(fixture.community.id, fixture.admin.id);

  expect(result).toEqual({ success: true });

  const membership = await prisma.communityMembership.findUniqueOrThrow({
    where: {
      userId_communityId: {
        userId: fixture.admin.id,
        communityId: fixture.community.id
      }
    }
  });

  expect(membership.status).toBe('LEFT');
  expect(membership.role).toBe('ADMIN');
});

it('allows an owner to leave when another active owner exists', async () => {
  const fixture = await createFixture();

  await createTestMembership({
    userId: fixture.secondOwner.id,
    communityId: fixture.community.id,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  const result = await leaveCommunity(fixture.community.id, fixture.owner.id);

  expect(result).toEqual({ success: true });

  const membership = await prisma.communityMembership.findUniqueOrThrow({
    where: {
      userId_communityId: {
        userId: fixture.owner.id,
        communityId: fixture.community.id
      }
    }
  });

  expect(membership.status).toBe('LEFT');
});

it('prevents the last active owner from leaving', async () => {
  const fixture = await createFixture();

  const result = await leaveCommunity(fixture.community.id, fixture.owner.id);

  expect(result).toEqual({
    success: false,
    reason: 'LAST_OWNER'
  });

  const membership = await prisma.communityMembership.findUniqueOrThrow({
    where: {
      userId_communityId: {
        userId: fixture.owner.id,
        communityId: fixture.community.id
      }
    }
  });

  expect(membership.status).toBe('ACTIVE');
});

it('returns COMMUNITY_NOT_FOUND for a nonexistent community', async () => {
  const fixture = await createFixture();

  const result = await leaveCommunity('nonexistent-community-id', fixture.member.id);

  expect(result).toEqual({
    success: false,
    reason: 'COMMUNITY_NOT_FOUND'
  });
});

it('returns MEMBERSHIP_NOT_FOUND when the user has no membership', async () => {
  const fixture = await createFixture();

  const result = await leaveCommunity(fixture.community.id, fixture.outsider.id);

  expect(result).toEqual({
    success: false,
    reason: 'MEMBERSHIP_NOT_FOUND'
  });
});

it('does not allow an inactive membership to leave again', async () => {
  const fixture = await createFixture();

  await prisma.communityMembership.update({
    where: {
      userId_communityId: {
        userId: fixture.member.id,
        communityId: fixture.community.id
      }
    },
    data: {
      status: 'LEFT'
    }
  });

  const result = await leaveCommunity(fixture.community.id, fixture.member.id);

  expect(result).toEqual({
    success: false,
    reason: 'MEMBERSHIP_NOT_ACTIVE'
  });
});

it('prevents concurrent departures from removing the last active owner', async () => {
  const fixture = await createFixture();

  await createTestMembership({
    userId: fixture.secondOwner.id,
    communityId: fixture.community.id,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  const results = await Promise.all([
    leaveCommunity(fixture.community.id, fixture.owner.id),
    leaveCommunity(fixture.community.id, fixture.secondOwner.id)
  ]);

  expect(results.filter((result) => result.success)).toHaveLength(1);

  expect(
    results.filter((result) => !result.success && result.reason === 'LAST_OWNER')
  ).toHaveLength(1);

  const activeOwners = await prisma.communityMembership.findMany({
    where: {
      communityId: fixture.community.id,
      role: 'OWNER',
      status: 'ACTIVE'
    }
  });

  expect(activeOwners).toHaveLength(1);

  const ownerMemberships = await prisma.communityMembership.findMany({
    where: {
      communityId: fixture.community.id,
      role: 'OWNER'
    }
  });

  expect(ownerMemberships).toHaveLength(2);
  expect(ownerMemberships.filter((membership) => membership.status === 'LEFT')).toHaveLength(1);
});
