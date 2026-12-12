// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import {
  requestCommunityJoin,
  getPendingCommunityJoinRequests,
  approveCommunityJoinRequest,
  rejectCommunityJoinRequest
} from '../../src/lib/server/services/community-join-request';

import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();

const testEmails = [
  'join-admin-owner@example.com',
  'join-admin-admin@example.com',
  'join-admin-member@example.com',
  'join-admin-requester@example.com',
  'join-admin-outsider@example.com'
];

const testCommunityName = 'Join Request Admin Integration Test';

async function createFixture() {
  const [owner, admin, member, requester, outsider] = await Promise.all(
    testEmails.map((email) => createTestUser(email))
  );

  const community = await createTestCommunity({
    name: testCommunityName,
    joinPolicy: 'APPROVAL'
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
    admin,
    member,
    requester,
    outsider,
    community
  };
}

async function createPendingRequest(communityId: string, userId: string) {
  const result = await requestCommunityJoin(communityId, userId);

  if (!result.success) {
    throw new Error(`Join request creation failed: ${result.reason}`);
  }

  return result.request;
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

it.each(['OWNER', 'ADMIN'] as const)(
  'allows an active %s to list pending join requests',
  async (role) => {
    const fixture = await createFixture();

    const actorId = role === 'OWNER' ? fixture.owner.id : fixture.admin.id;

    await createPendingRequest(fixture.community.id, fixture.requester.id);

    const result = await getPendingCommunityJoinRequests(fixture.community.id, actorId);

    expect(result.success).toBe(true);

    if (!result.success) {
      throw new Error('Pending requests lookup unexpectedly failed');
    }

    expect(result.requests).toHaveLength(1);
    expect(result.requests[0].user.id).toBe(fixture.requester.id);
    expect(result.requests[0].user.name).toBe(fixture.requester.name);
  }
);

it.each([
  ['regular member', 'member'],
  ['user without membership', 'outsider']
] as const)('denies pending requests listing to a %s', async (_description, actor) => {
  const fixture = await createFixture();

  const actorId = actor === 'member' ? fixture.member.id : fixture.outsider.id;

  const result = await getPendingCommunityJoinRequests(fixture.community.id, actorId);

  expect(result).toEqual({
    success: false,
    reason: 'FORBIDDEN'
  });
});

it('denies pending requests listing to an inactive admin', async () => {
  const fixture = await createFixture();

  await prisma.communityMembership.update({
    where: {
      userId_communityId: {
        userId: fixture.admin.id,
        communityId: fixture.community.id
      }
    },
    data: {
      status: 'REMOVED'
    }
  });

  const result = await getPendingCommunityJoinRequests(fixture.community.id, fixture.admin.id);

  expect(result).toEqual({
    success: false,
    reason: 'FORBIDDEN'
  });
});

it('returns an error when listing requests for a nonexistent community', async () => {
  const fixture = await createFixture();

  const result = await getPendingCommunityJoinRequests(
    'nonexistent-community-id',
    fixture.owner.id
  );

  expect(result).toEqual({
    success: false,
    reason: 'COMMUNITY_NOT_FOUND'
  });
});

it.each(['OWNER', 'ADMIN'] as const)(
  'allows an active %s to approve a pending request',
  async (role) => {
    const fixture = await createFixture();

    const actorId = role === 'OWNER' ? fixture.owner.id : fixture.admin.id;

    const request = await createPendingRequest(fixture.community.id, fixture.requester.id);

    const result = await approveCommunityJoinRequest(fixture.community.id, request.id, actorId);

    expect(result).toEqual({ success: true });

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: fixture.requester.id,
          communityId: fixture.community.id
        }
      }
    });

    expect(membership?.status).toBe('ACTIVE');
    expect(membership?.role).toBe('MEMBER');
    expect(membership?.joinedAt).toBeInstanceOf(Date);
  }
);

it.each(['member', 'outsider', 'inactive-admin'] as const)(
  'denies approval by a %s',
  async (actor) => {
    const fixture = await createFixture();

    let actorId: string;

    if (actor === 'member') {
      actorId = fixture.member.id;
    } else if (actor === 'outsider') {
      actorId = fixture.outsider.id;
    } else {
      actorId = fixture.admin.id;

      await prisma.communityMembership.update({
        where: {
          userId_communityId: {
            userId: fixture.admin.id,
            communityId: fixture.community.id
          }
        },
        data: {
          status: 'REMOVED'
        }
      });
    }

    const request = await createPendingRequest(fixture.community.id, fixture.requester.id);

    const result = await approveCommunityJoinRequest(fixture.community.id, request.id, actorId);

    expect(result).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: fixture.requester.id,
          communityId: fixture.community.id
        }
      }
    });

    expect(membership?.status).toBe('PENDING');
  }
);

it('does not approve an already processed request', async () => {
  const fixture = await createFixture();

  const request = await createPendingRequest(fixture.community.id, fixture.requester.id);

  await approveCommunityJoinRequest(fixture.community.id, request.id, fixture.owner.id);

  const result = await approveCommunityJoinRequest(
    fixture.community.id,
    request.id,
    fixture.owner.id
  );

  expect(result).toEqual({
    success: false,
    reason: 'REQUEST_NOT_PENDING'
  });
});

it('returns an error when approving a nonexistent request', async () => {
  const fixture = await createFixture();

  const result = await approveCommunityJoinRequest(
    fixture.community.id,
    'nonexistent-request-id',
    fixture.owner.id
  );

  expect(result).toEqual({
    success: false,
    reason: 'REQUEST_NOT_FOUND'
  });
});

it.each(['OWNER', 'ADMIN'] as const)(
  'allows an active %s to reject a pending request',
  async (role) => {
    const fixture = await createFixture();

    const actorId = role === 'OWNER' ? fixture.owner.id : fixture.admin.id;

    const request = await createPendingRequest(fixture.community.id, fixture.requester.id);

    const result = await rejectCommunityJoinRequest(fixture.community.id, request.id, actorId);

    expect(result).toEqual({ success: true });

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: fixture.requester.id,
          communityId: fixture.community.id
        }
      }
    });

    expect(membership?.status).toBe('REJECTED');
    expect(membership?.joinedAt).toBeNull();
  }
);

it.each(['member', 'outsider', 'inactive-admin'] as const)(
  'denies rejection by a %s',
  async (actor) => {
    const fixture = await createFixture();

    let actorId: string;

    if (actor === 'member') {
      actorId = fixture.member.id;
    } else if (actor === 'outsider') {
      actorId = fixture.outsider.id;
    } else {
      actorId = fixture.admin.id;

      await prisma.communityMembership.update({
        where: {
          userId_communityId: {
            userId: fixture.admin.id,
            communityId: fixture.community.id
          }
        },
        data: {
          status: 'REMOVED'
        }
      });
    }

    const request = await createPendingRequest(fixture.community.id, fixture.requester.id);

    const result = await rejectCommunityJoinRequest(fixture.community.id, request.id, actorId);

    expect(result).toEqual({
      success: false,
      reason: 'FORBIDDEN'
    });

    const membership = await prisma.communityMembership.findUnique({
      where: {
        userId_communityId: {
          userId: fixture.requester.id,
          communityId: fixture.community.id
        }
      }
    });

    expect(membership?.status).toBe('PENDING');
  }
);

it('does not reject an already processed request', async () => {
  const fixture = await createFixture();

  const request = await createPendingRequest(fixture.community.id, fixture.requester.id);

  await rejectCommunityJoinRequest(fixture.community.id, request.id, fixture.owner.id);

  const result = await rejectCommunityJoinRequest(
    fixture.community.id,
    request.id,
    fixture.owner.id
  );

  expect(result).toEqual({
    success: false,
    reason: 'REQUEST_NOT_PENDING'
  });
});

it('returns an error when rejecting a nonexistent request', async () => {
  const fixture = await createFixture();

  const result = await rejectCommunityJoinRequest(
    fixture.community.id,
    'nonexistent-request-id',
    fixture.owner.id
  );

  expect(result).toEqual({
    success: false,
    reason: 'REQUEST_NOT_FOUND'
  });
});
