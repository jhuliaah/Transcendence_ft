// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { listMyCommunities } from '../../src/lib/server/services/community-listing';

import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();
const emails = ['my-communities@example.com'];
const communityNames = [
  'Mine Beta',
  'Mine Alpha Private',
  'Mine Pending',
  'Mine Left',
  'Mine Removed Member',
  'Mine Deleted'
];

beforeEach(() => cleanupTestData({ userEmails: emails, communityNames }));

afterAll(async () => {
  await cleanupTestData({ userEmails: emails, communityNames });
  await prisma.$disconnect();
});

it('lists only the active, not removed communities of the user, by name, with the role', async () => {
  const user = await createTestUser(emails[0], 'Member');

  const join = async (
    name: string,
    status: 'ACTIVE' | 'PENDING' | 'LEFT' | 'REMOVED',
    role: 'OWNER' | 'ADMIN' | 'MEMBER' = 'MEMBER',
    visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC'
  ) => {
    const community = await createTestCommunity({ name, visibility });
    await createTestMembership({ userId: user.id, communityId: community.id, status, role });
    return community;
  };

  const beta = await join('Mine Beta', 'ACTIVE', 'OWNER');
  const alpha = await join('Mine Alpha Private', 'ACTIVE', 'ADMIN', 'PRIVATE');
  await join('Mine Pending', 'PENDING');
  await join('Mine Left', 'LEFT');
  await join('Mine Removed Member', 'REMOVED');
  const deleted = await join('Mine Deleted', 'ACTIVE');
  await prisma.community.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });

  expect(await listMyCommunities(user.id)).toEqual([
    { id: alpha.id, name: 'Mine Alpha Private', role: 'ADMIN' },
    { id: beta.id, name: 'Mine Beta', role: 'OWNER' }
  ]);
});
