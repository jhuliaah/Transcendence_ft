// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { listChatConversations, markChatRead } from '../../src/lib/server/services/chat-overview';

import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const emails = ['overview-me@example.com', 'overview-friend@example.com'];
const communityNames = [
  'Overview Quiet',
  'Overview Busy',
  'Overview Older',
  'Overview Left',
  'Overview Removed'
];

beforeEach(() => cleanupTestData({ userEmails: emails, communityNames }));

afterAll(async () => {
  await cleanupTestData({ userEmails: emails, communityNames });
  await prisma.$disconnect();
});

it('lists my active communities with their last message, most recent first', async () => {
  const me = await createTestUser(emails[0], 'Me');
  const friend = await createTestUser(emails[1], 'Friend');

  const communities = {
    quiet: await createTestCommunity({ name: 'Overview Quiet' }),
    busy: await createTestCommunity({ name: 'Overview Busy' }),
    older: await createTestCommunity({ name: 'Overview Older' }),
    left: await createTestCommunity({ name: 'Overview Left' }),
    removed: await createTestCommunity({ name: 'Overview Removed' })
  };

  for (const [key, community] of Object.entries(communities)) {
    await createTestMembership({
      userId: me.id,
      communityId: community.id,
      status: key === 'left' ? 'LEFT' : 'ACTIVE'
    });
  }

  await prisma.community.update({
    where: { id: communities.removed.id },
    data: { deletedAt: new Date() }
  });

  const message = (communityId: string, content: string, createdAt: Date) =>
    prisma.event.create({
      data: {
        communityId,
        authorId: friend.id,
        kind: 1,
        tags: [['h', communityId]],
        content,
        createdAt
      }
    });

  await message(communities.older.id, 'old news', new Date('2026-12-01T10:00:00Z'));
  await message(communities.busy.id, 'first', new Date('2026-12-10T10:00:00Z'));
  await message(communities.busy.id, 'latest', new Date('2026-12-11T10:00:00Z'));
  await message(communities.left.id, 'not mine anymore', new Date('2026-12-12T10:00:00Z'));

  // "Quiet" has no message: it is sorted by its creation date, which is now.
  const conversations = await listChatConversations(me.id);

  expect(conversations.map((conversation) => conversation.name)).toEqual([
    'Overview Quiet',
    'Overview Busy',
    'Overview Older'
  ]);
  expect(conversations[0].lastMessage).toBeNull();
  expect(conversations[1].lastMessage).toMatchObject({
    content: 'latest',
    authorId: friend.id,
    authorName: 'Friend'
  });
});

it('counts only messages from other people, sent after I joined and not read yet', async () => {
  const me = await createTestUser(emails[0], 'Me');
  const friend = await createTestUser(emails[1], 'Friend');
  const community = await createTestCommunity({ name: 'Overview Busy' });

  const message = (authorId: string, createdAt = new Date()) =>
    prisma.event.create({
      data: {
        communityId: community.id,
        authorId,
        kind: 1,
        tags: [['h', community.id]],
        content: 'hi',
        createdAt
      }
    });
  const unread = async () => (await listChatConversations(me.id))[0].unreadCount;

  await createTestMembership({ userId: me.id, communityId: community.id, status: 'ACTIVE' });

  await message(friend.id, new Date('2026-01-01T10:00:00Z'));
  await message(me.id);
  expect(await unread()).toBe(0);

  const first = await message(friend.id);
  const second = await message(friend.id);
  expect(await unread()).toBe(2);

  await markChatRead([me.id], community.id, second.seq);
  expect(await unread()).toBe(0);

  // Reading never goes back.
  await markChatRead([me.id], community.id, first.seq);
  expect(await unread()).toBe(0);
});
