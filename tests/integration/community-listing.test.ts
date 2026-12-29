// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import {
  getCommunityDetails,
  listPublicCommunities
} from '../../src/lib/server/services/community-listing';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

const prisma = getPrisma();

const testEmails = [
  'listing-owner@example.com',
  'listing-member@example.com',
  'listing-pending@example.com',
  'listing-invited@example.com',
  'listing-outsider@example.com'
];

const testCommunityNames = ['Listing Public Community', 'Listing Private Community'];

async function setup() {
  const [owner, member, pending, invited, outsider] = await Promise.all(
    testEmails.map((email, index) =>
      createTestUser(email, ['Owner', 'Member', 'Pending', 'Invited', 'Outsider'][index])
    )
  );

  const publicCommunity = await createTestCommunity({
    name: testCommunityNames[0],
    description: 'Visible to everyone.',
    visibility: 'PUBLIC'
  });
  const privateCommunity = await createTestCommunity({
    name: testCommunityNames[1],
    visibility: 'PRIVATE'
  });

  for (const community of [publicCommunity, privateCommunity]) {
    await createTestMembership({
      userId: owner.id,
      communityId: community.id,
      role: 'OWNER',
      status: 'ACTIVE'
    });
    await createTestMembership({ userId: member.id, communityId: community.id, status: 'ACTIVE' });
    await createTestMembership({
      userId: pending.id,
      communityId: community.id,
      status: 'PENDING'
    });
  }

  await prisma.communityInvitation.create({
    data: {
      communityId: privateCommunity.id,
      invitedById: owner.id,
      invitedUserId: invited.id,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  });

  return { owner, member, pending, invited, outsider, publicCommunity, privateCommunity };
}

async function cleanup() {
  // Convites bloqueiam a exclusão dos usuários (onDelete: Restrict), por isso a comunidade sai antes.
  await cleanupTestData({ communityNames: testCommunityNames });
  await cleanupTestData({ userEmails: testEmails });
}

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('listPublicCommunities', () => {
  it('lists public communities only, counting active members', async () => {
    const { publicCommunity } = await setup();

    const communities = await listPublicCommunities(null);
    const names = communities.map((community) => community.name);

    expect(names).toContain(testCommunityNames[0]);
    expect(names).not.toContain(testCommunityNames[1]);

    const listed = communities.find((community) => community.id === publicCommunity.id);
    expect(listed).toMatchObject({
      description: 'Visible to everyone.',
      memberCount: 2,
      participation: { status: 'NONE' }
    });
  });

  it('includes the participation status of an authenticated viewer', async () => {
    const { owner, pending, publicCommunity } = await setup();

    const asOwner = await listPublicCommunities(owner.id);
    const asPending = await listPublicCommunities(pending.id);

    expect(asOwner.find((c) => c.id === publicCommunity.id)?.participation).toEqual({
      status: 'MEMBER',
      role: 'OWNER'
    });
    expect(asPending.find((c) => c.id === publicCommunity.id)?.participation).toEqual({
      status: 'PENDING_REQUEST'
    });
  });
});

describe('getCommunityDetails', () => {
  it('reports rejected and removed participation on a public community', async () => {
    const { pending, member, publicCommunity } = await setup();

    await prisma.communityMembership.updateMany({
      where: { communityId: publicCommunity.id, userId: pending.id },
      data: { status: 'REJECTED' }
    });
    await prisma.communityMembership.updateMany({
      where: { communityId: publicCommunity.id, userId: member.id },
      data: { status: 'REMOVED' }
    });

    const asRejected = await getCommunityDetails(publicCommunity.id, pending.id);
    const asRemoved = await getCommunityDetails(publicCommunity.id, member.id);

    expect(asRejected.success && asRejected.community.participation).toEqual({
      status: 'REJECTED'
    });
    expect(asRemoved.success && asRemoved.community.participation).toEqual({ status: 'REMOVED' });
    expect(asRemoved.success && asRemoved.community.memberCount).toBe(1);
  });

  it('returns basic information of a public community', async () => {
    const { publicCommunity } = await setup();

    const result = await getCommunityDetails(publicCommunity.id, null);

    expect(result).toMatchObject({
      success: true,
      community: {
        name: testCommunityNames[0],
        ownerName: 'Owner',
        memberCount: 2,
        visibility: 'PUBLIC'
      }
    });
  });

  it('allows active members and invited users to see a private community', async () => {
    const { member, invited, privateCommunity } = await setup();

    const asMember = await getCommunityDetails(privateCommunity.id, member.id);
    const asInvited = await getCommunityDetails(privateCommunity.id, invited.id);

    expect(asMember.success && asMember.community.participation).toEqual({
      status: 'MEMBER',
      role: 'MEMBER'
    });
    expect(asInvited.success && asInvited.community.participation).toEqual({
      status: 'INVITED'
    });
  });

  it('hides a private community from visitors, outsiders and pending requesters', async () => {
    const { pending, outsider, privateCommunity } = await setup();

    for (const viewerId of [null, outsider.id, pending.id]) {
      await expect(getCommunityDetails(privateCommunity.id, viewerId)).resolves.toEqual({
        success: false,
        reason: 'COMMUNITY_NOT_FOUND'
      });
    }
  });

  it('hides a private community once the invitation has expired', async () => {
    const { invited, privateCommunity } = await setup();

    await prisma.communityInvitation.updateMany({
      where: { communityId: privateCommunity.id, invitedUserId: invited.id },
      data: { expiresAt: new Date(Date.now() - 1000) }
    });

    const result = await getCommunityDetails(privateCommunity.id, invited.id);

    expect(result.success).toBe(false);
  });

  it('returns COMMUNITY_NOT_FOUND for a nonexistent community', async () => {
    await expect(getCommunityDetails('nonexistent-community-id', null)).resolves.toEqual({
      success: false,
      reason: 'COMMUNITY_NOT_FOUND'
    });
  });
});
