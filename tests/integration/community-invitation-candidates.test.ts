// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { orderPair } from '../../src/lib/friends/relation';
import {
  INVITATION_CANDIDATE_LIMIT,
  listInvitationCandidates
} from '../../src/lib/server/services/community-invitation-candidates';

import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();

const testEmails = [
  'candidates-owner@example.com',
  'candidates-member@example.com',
  'candidates-friend@example.com',
  'candidates-invited@example.com',
  'candidates-left@example.com',
  'candidates-outsider@example.com',
  ...Array.from(
    { length: INVITATION_CANDIDATE_LIMIT + 2 },
    (_, i) => `candidates-many-${i}@example.com`
  )
];

const testCommunityName = 'Invitation Candidates Integration Test';

async function createFixture() {
  const owner = await createTestUser('candidates-owner@example.com', 'Dona Candidatos');
  const member = await createTestUser('candidates-member@example.com', 'Membro Zeta Candidato');
  const friend = await createTestUser('candidates-friend@example.com', 'Amigo Zeta Candidato');
  const invited = await createTestUser(
    'candidates-invited@example.com',
    'Convidado Zeta Candidato'
  );
  const left = await createTestUser('candidates-left@example.com', 'Saiu Zeta Candidato');
  const outsider = await createTestUser('candidates-outsider@example.com', 'Outra Pessoa');

  const community = await createTestCommunity({ name: testCommunityName, visibility: 'PRIVATE' });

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
    userId: left.id,
    communityId: community.id,
    role: 'MEMBER',
    status: 'LEFT'
  });

  const [userAId, userBId] = orderPair(owner.id, friend.id);
  await prisma.friendship.create({
    data: { userAId, userBId, requesterId: owner.id, status: 'ACCEPTED', acceptedAt: new Date() }
  });

  await prisma.communityInvitation.create({
    data: {
      communityId: community.id,
      invitedById: owner.id,
      invitedUserId: invited.id,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  });

  return { owner, member, friend, invited, left, outsider, community };
}

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: [testCommunityName] });
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: [testCommunityName] });
  await prisma.$disconnect();
});

it('offers the friends of the manager when nothing is typed', async () => {
  const { owner, friend, community } = await createFixture();

  const result = await listInvitationCandidates(community.id, owner.id, ' ');

  expect(result).toEqual({
    success: true,
    source: 'friends',
    people: [{ id: friend.id, name: 'Amigo Zeta Candidato', avatarUrl: null, invited: false }]
  });
});

it('searches by name, skips active members and marks pending invitations', async () => {
  const { owner, friend, invited, left, community } = await createFixture();

  const result = await listInvitationCandidates(community.id, owner.id, 'zeta candidato');

  expect(result).toEqual({
    success: true,
    source: 'search',
    people: [
      { id: friend.id, name: 'Amigo Zeta Candidato', avatarUrl: null, invited: false },
      { id: invited.id, name: 'Convidado Zeta Candidato', avatarUrl: null, invited: true },
      { id: left.id, name: 'Saiu Zeta Candidato', avatarUrl: null, invited: false }
    ]
  });
});

it('ignores an expired invitation', async () => {
  const { owner, invited, community } = await createFixture();
  await prisma.communityInvitation.updateMany({
    where: { communityId: community.id, invitedUserId: invited.id },
    data: { expiresAt: new Date(Date.now() - 1000) }
  });

  const result = await listInvitationCandidates(community.id, owner.id, 'Convidado Zeta');

  expect(result.success && result.people).toEqual([
    { id: invited.id, name: 'Convidado Zeta Candidato', avatarUrl: null, invited: false }
  ]);
});

it('returns at most the candidate limit', async () => {
  const { owner, community } = await createFixture();
  await Promise.all(
    Array.from({ length: INVITATION_CANDIDATE_LIMIT + 2 }, (_, i) =>
      createTestUser(`candidates-many-${i}@example.com`, `Muitos Candidatos ${i}`)
    )
  );

  const result = await listInvitationCandidates(community.id, owner.id, 'Muitos Candidatos');

  expect(result.success && result.people).toHaveLength(INVITATION_CANDIDATE_LIMIT);
});

it('refuses a member who cannot invite and hides the community from outsiders', async () => {
  const { member, outsider, community } = await createFixture();

  expect(await listInvitationCandidates(community.id, member.id, '')).toEqual({
    success: false,
    reason: 'FORBIDDEN'
  });
  expect(await listInvitationCandidates(community.id, outsider.id, '')).toEqual({
    success: false,
    reason: 'COMMUNITY_NOT_FOUND'
  });
});

it('does not list candidates for a removed community', async () => {
  const { owner, community } = await createFixture();
  await prisma.community.update({ where: { id: community.id }, data: { deletedAt: new Date() } });

  expect(await listInvitationCandidates(community.id, owner.id, '')).toEqual({
    success: false,
    reason: 'COMMUNITY_NOT_FOUND'
  });
});
