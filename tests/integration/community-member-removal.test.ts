// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';
import { getPrisma } from '../../src/lib/server/db';
import { authorizeCommunityAction } from '../../src/lib/server/services/community-access';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';

const prisma = getPrisma();

const emails = [
  'removal-owner@example.com',
  'removal-admin@example.com',
  'removal-member@example.com',
  'removal-other@example.com',
  'removal-outsider@example.com'
];
const communityName = 'Member Removal Community';

async function cleanup() {
  await prisma.community.deleteMany({ where: { name: communityName } });
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

async function seed() {
  const [owner, admin, member, other, outsider] = await Promise.all(
    emails.map((email) => prisma.user.create({ data: { email } }))
  );

  const community = await prisma.community.create({
    data: {
      name: communityName,
      memberships: {
        create: [
          { userId: owner.id, role: 'OWNER', status: 'ACTIVE' },
          { userId: admin.id, role: 'ADMIN', status: 'ACTIVE' },
          { userId: member.id, role: 'MEMBER', status: 'ACTIVE', joinedAt: new Date() },
          { userId: other.id, role: 'MEMBER', status: 'ACTIVE' }
        ]
      }
    }
  });

  return { owner, admin, member, other, outsider, communityId: community.id };
}

async function statusOf(userId: string, communityId: string) {
  const membership = await prisma.communityMembership.findUnique({
    where: { userId_communityId: { userId, communityId } }
  });

  return membership?.status;
}

async function joinedAtOf(userId: string, communityId: string) {
  const membership = await prisma.communityMembership.findUnique({
    where: { userId_communityId: { userId, communityId } }
  });

  return membership?.joinedAt;
}

it('lets an admin remove a member and keeps the membership as REMOVED', async () => {
  const { admin, member, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: admin.id, targetUserId: member.id })
  ).toEqual({
    success: true
  });

  expect(await statusOf(member.id, communityId)).toBe('REMOVED');
  expect(await joinedAtOf(member.id, communityId)).toBeNull();

  // A removed member has no access any more.
  expect(
    await authorizeCommunityAction({ userId: member.id, communityId, action: 'message:send' })
  ).toEqual({ allowed: false, reason: 'NOT_MEMBER' });
});

it('lets the owner remove an admin', async () => {
  const { owner, admin, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: owner.id, targetUserId: admin.id })
  ).toEqual({
    success: true
  });

  expect(await statusOf(admin.id, communityId)).toBe('REMOVED');
});

it('never lets an admin remove the owner or another admin', async () => {
  const { owner, admin, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: admin.id, targetUserId: owner.id })
  ).toEqual({
    success: false,
    reason: 'TARGET_PROTECTED'
  });

  expect(await statusOf(owner.id, communityId)).toBe('ACTIVE');
});

it('does not let a regular member remove anyone', async () => {
  const { member, other, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: member.id, targetUserId: other.id })
  ).toEqual({
    success: false,
    reason: 'FORBIDDEN'
  });

  expect(await statusOf(other.id, communityId)).toBe('ACTIVE');
});

it('does not let users remove themselves (leaving is a separate feature)', async () => {
  const { admin, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: admin.id, targetUserId: admin.id })
  ).toEqual({
    success: false,
    reason: 'FORBIDDEN'
  });
});

it('does not reveal anything to people outside the community', async () => {
  const { outsider, member, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: outsider.id, targetUserId: member.id })
  ).toEqual({
    success: false,
    reason: 'NOT_MEMBER'
  });
});

it('reports a target that is not an active member', async () => {
  const { owner, outsider, communityId } = await seed();

  expect(
    await removeCommunityMember({ communityId, actorId: owner.id, targetUserId: outsider.id })
  ).toEqual({
    success: false,
    reason: 'TARGET_NOT_FOUND'
  });
});
