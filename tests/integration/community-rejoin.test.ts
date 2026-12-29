// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import {
  acceptCommunityInvitation,
  createCommunityInvitation
} from '../../src/lib/server/services/community-invitation';
import {
  approveCommunityJoinRequest,
  cancelCommunityJoinRequest,
  rejectCommunityJoinRequest,
  requestCommunityJoin
} from '../../src/lib/server/services/community-join-request';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import { getCommunityDetails } from '../../src/lib/server/services/community-listing';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();
const userEmails = ['rejoin-owner@example.com', 'rejoin-person@example.com'];
const communityNames = ['Rejoin Integration Test'];

let ownerId: string;
let personId: string;

beforeEach(async () => {
  await cleanupTestData({ userEmails, communityNames });
  ownerId = (await createTestUser(userEmails[0])).id;
  personId = (await createTestUser(userEmails[1])).id;
});

afterAll(async () => {
  await cleanupTestData({ userEmails, communityNames });
  await prisma.$disconnect();
});

async function openCommunity(visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC') {
  const { id } = await createTestCommunity({
    name: communityNames[0],
    visibility,
    joinPolicy: 'OPEN'
  });
  await createTestMembership({
    userId: ownerId,
    communityId: id,
    role: 'OWNER',
    status: 'ACTIVE'
  });
  return id;
}

async function removedFromOpenCommunity() {
  const communityId = await openCommunity();
  await requestCommunityJoin(communityId, personId);
  await removeCommunityMember({ communityId, actorId: ownerId, targetUserId: personId });
  return communityId;
}

async function askToJoin(communityId: string) {
  const result = await requestCommunityJoin(communityId, personId);
  if (!result.success) throw new Error(result.reason);
  return result.request;
}

it('makes who was removed wait for an approval, even when the entry is open', async () => {
  const communityId = await removedFromOpenCommunity();
  const request = await askToJoin(communityId);
  expect(request.status).toBe('PENDING');

  // Approved, the removal is forgotten: leaving and coming back is free again.
  await approveCommunityJoinRequest(communityId, request.id, ownerId);
  await leaveCommunity(communityId, personId);
  expect((await askToJoin(communityId)).status).toBe('ACTIVE');
});

it('keeps the removal when the request to come back is cancelled', async () => {
  const communityId = await removedFromOpenCommunity();
  await askToJoin(communityId);
  expect(await cancelCommunityJoinRequest(communityId, personId)).toEqual({ success: true });

  expect((await askToJoin(communityId)).status).toBe('PENDING');
});

it('keeps the removal when the request to come back is refused', async () => {
  const communityId = await removedFromOpenCommunity();
  const request = await askToJoin(communityId);
  await rejectCommunityJoinRequest(communityId, request.id, ownerId);

  const details = await getCommunityDetails(communityId, personId);
  expect(details.success && details.community.participation).toEqual({ status: 'REMOVED' });
  expect((await askToJoin(communityId)).status).toBe('PENDING');
});

it('lets an invitation bring back who was removed', async () => {
  const communityId = await removedFromOpenCommunity();
  const created = await createCommunityInvitation(communityId, personId, ownerId);
  if (!created.success) throw new Error(created.reason);

  expect(await acceptCommunityInvitation(created.invitation.id, personId)).toMatchObject({
    success: true
  });
  await leaveCommunity(communityId, personId);
  expect((await askToJoin(communityId)).status).toBe('ACTIVE');
});

it('lets who left an open community come back at once', async () => {
  const communityId = await openCommunity();
  await askToJoin(communityId);
  await leaveCommunity(communityId, personId);

  expect((await askToJoin(communityId)).status).toBe('ACTIVE');
});

it('does not let anyone into a private community without an invitation', async () => {
  const communityId = await openCommunity('PRIVATE');

  expect(await requestCommunityJoin(communityId, personId)).toEqual({
    success: false,
    reason: 'COMMUNITY_NOT_FOUND'
  });
  expect(await prisma.communityMembership.count({ where: { communityId, userId: personId } })).toBe(
    0
  );
});
