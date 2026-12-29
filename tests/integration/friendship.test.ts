// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { FRIENDSHIP_KIND } from '../../src/lib/friends/relation';
import { getPrisma } from '../../src/lib/server/db';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  getRelation,
  listFriends,
  listReceivedRequests,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest
} from '../../src/lib/server/services/friendship';

import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();
const emails = ['friend-ana@example.com', 'friend-beto@example.com', 'friend-caio@example.com'];

let ana: { id: string };
let beto: { id: string };
let caio: { id: string };

beforeEach(async () => {
  await cleanupTestData({ userEmails: emails });
  ana = await createTestUser(emails[0], 'Ana');
  beto = await createTestUser(emails[1], 'Beto');
  caio = await createTestUser(emails[2], 'Caio');
});

afterAll(async () => {
  await cleanupTestData({ userEmails: emails });
  await prisma.$disconnect();
});

function friendshipEvents() {
  return prisma.event.findMany({
    where: { kind: FRIENDSHIP_KIND, authorId: { in: [ana.id, beto.id, caio.id] } },
    orderBy: { seq: 'asc' },
    select: { authorId: true, communityId: true, tags: true, content: true }
  });
}

async function countEvents(content: string): Promise<number> {
  const events = await friendshipEvents();
  return events.filter((event) => event.content === content).length;
}

async function countNotifications(userId: string, type: string): Promise<number> {
  return prisma.notification.count({ where: { userId, type } });
}

describe('friendship', () => {
  it('goes from request to friends, with one event per action and notifications', async () => {
    expect(await sendFriendRequest(ana.id, beto.id)).toEqual({ ok: true, relation: 'sent' });
    expect(await getRelation(ana.id, beto.id)).toBe('sent');
    expect(await getRelation(beto.id, ana.id)).toBe('received');

    const requests = await listReceivedRequests(beto.id);
    expect(requests.map((request) => request.name)).toEqual(['Ana']);

    expect(await acceptFriendRequest(beto.id, ana.id)).toEqual({ ok: true, relation: 'friends' });
    expect(await getRelation(ana.id, beto.id)).toBe('friends');
    expect((await listFriends(ana.id)).map((friend) => friend.name)).toEqual(['Beto']);
    expect((await listFriends(beto.id)).map((friend) => friend.name)).toEqual(['Ana']);
    expect(await listReceivedRequests(beto.id)).toEqual([]);

    expect(await friendshipEvents()).toEqual([
      { authorId: ana.id, communityId: null, tags: [['p', beto.id]], content: 'request' },
      { authorId: beto.id, communityId: null, tags: [['p', ana.id]], content: 'accept' }
    ]);

    const notifications = await prisma.notification.findMany({
      where: { userId: { in: [ana.id, beto.id] } },
      select: { userId: true, type: true, resourceType: true, resourceId: true }
    });

    expect(notifications).toEqual(
      expect.arrayContaining([
        { userId: beto.id, type: 'FRIEND_REQUEST', resourceType: 'USER', resourceId: ana.id },
        { userId: ana.id, type: 'FRIEND_ACCEPTED', resourceType: 'USER', resourceId: beto.id }
      ])
    );
  });

  it('refuses befriending oneself and unknown people', async () => {
    expect(await sendFriendRequest(ana.id, ana.id)).toEqual({ ok: false, error: 'self' });
    expect(await sendFriendRequest(ana.id, 'nobody')).toEqual({
      ok: false,
      error: 'user_not_found'
    });
  });

  it('answers a crossed request with already_received, without a second row', async () => {
    await sendFriendRequest(beto.id, ana.id);

    expect(await sendFriendRequest(ana.id, beto.id)).toEqual({
      ok: false,
      error: 'already_received'
    });

    expect(await sendFriendRequest(beto.id, ana.id)).toEqual({
      ok: false,
      error: 'already_exists'
    });

    expect(
      await prisma.friendship.count({ where: { requesterId: { in: [ana.id, beto.id] } } })
    ).toBe(1);
  });

  it('keeps a single row when both people ask at the same time', async () => {
    const results = await Promise.all([
      sendFriendRequest(ana.id, beto.id),
      sendFriendRequest(beto.id, ana.id),
      sendFriendRequest(ana.id, beto.id)
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);

    expect(
      await prisma.friendship.count({ where: { requesterId: { in: [ana.id, beto.id] } } })
    ).toBe(1);

    expect(await countEvents('request')).toBe(1);

    const notifications = await prisma.notification.findMany({
      where: { type: 'FRIEND_REQUEST', userId: { in: [ana.id, beto.id] } }
    });

    expect(notifications).toHaveLength(1);
  });

  it('allows only one of two simultaneous acceptances', async () => {
    await sendFriendRequest(ana.id, beto.id);

    const results = await Promise.all([
      acceptFriendRequest(beto.id, ana.id),
      acceptFriendRequest(beto.id, ana.id)
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: 'not_allowed' }]);

    expect(await getRelation(ana.id, beto.id)).toBe('friends');
    expect(await countEvents('accept')).toBe(1);
    expect(await countNotifications(ana.id, 'FRIEND_ACCEPTED')).toBe(1);

    expect(
      await prisma.friendship.count({
        where: {
          userAId: { in: [ana.id, beto.id] },
          userBId: { in: [ana.id, beto.id] },
          status: 'ACCEPTED'
        }
      })
    ).toBe(1);
  });

  it('allows only one of simultaneous acceptance and cancellation', async () => {
    await sendFriendRequest(ana.id, beto.id);

    const results = await Promise.all([
      acceptFriendRequest(beto.id, ana.id),
      cancelFriendRequest(ana.id, beto.id)
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: 'not_allowed' }]);

    const relation = await getRelation(ana.id, beto.id);

    if (relation === 'friends') {
      expect(await countEvents('accept')).toBe(1);
      expect(await countEvents('cancel')).toBe(0);
      expect(await countNotifications(ana.id, 'FRIEND_ACCEPTED')).toBe(1);
    } else {
      expect(relation).toBe('none');
      expect(await countEvents('accept')).toBe(0);
      expect(await countEvents('cancel')).toBe(1);
      expect(await countNotifications(ana.id, 'FRIEND_ACCEPTED')).toBe(0);
    }

    expect(await countEvents('request')).toBe(1);
    expect(await countNotifications(beto.id, 'FRIEND_REQUEST')).toBe(1);
  });

  it('allows only one of simultaneous acceptance and rejection', async () => {
    await sendFriendRequest(ana.id, beto.id);

    const results = await Promise.all([
      acceptFriendRequest(beto.id, ana.id),
      rejectFriendRequest(beto.id, ana.id)
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: 'not_allowed' }]);

    const relation = await getRelation(ana.id, beto.id);

    if (relation === 'friends') {
      expect(await countEvents('accept')).toBe(1);
      expect(await countEvents('reject')).toBe(0);
      expect(await countNotifications(ana.id, 'FRIEND_ACCEPTED')).toBe(1);
    } else {
      expect(relation).toBe('none');
      expect(await countEvents('accept')).toBe(0);
      expect(await countEvents('reject')).toBe(1);
      expect(await countNotifications(ana.id, 'FRIEND_ACCEPTED')).toBe(0);
    }

    expect(await countEvents('request')).toBe(1);
    expect(await countNotifications(beto.id, 'FRIEND_REQUEST')).toBe(1);
  });

  it('allows only one of two simultaneous removals', async () => {
    await sendFriendRequest(ana.id, beto.id);
    await acceptFriendRequest(beto.id, ana.id);

    const results = await Promise.all([
      removeFriend(ana.id, beto.id),
      removeFriend(ana.id, beto.id)
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: 'not_allowed' }]);

    expect(await getRelation(ana.id, beto.id)).toBe('none');
    expect(await countEvents('remove')).toBe(1);
    expect(await countEvents('accept')).toBe(1);
    expect(await countNotifications(ana.id, 'FRIEND_ACCEPTED')).toBe(1);

    expect(
      await prisma.friendship.count({
        where: {
          userAId: { in: [ana.id, beto.id] },
          userBId: { in: [ana.id, beto.id] }
        }
      })
    ).toBe(0);
  });

  it('lets only the right person accept, reject, cancel or remove', async () => {
    await sendFriendRequest(ana.id, beto.id);

    // Ana asked: she cannot accept or reject her own request, and Caio has nothing to do with it.
    expect(await acceptFriendRequest(ana.id, beto.id)).toEqual({
      ok: false,
      error: 'not_allowed'
    });

    expect(await rejectFriendRequest(ana.id, beto.id)).toEqual({
      ok: false,
      error: 'not_allowed'
    });

    expect(await acceptFriendRequest(caio.id, ana.id)).toEqual({
      ok: false,
      error: 'not_allowed'
    });

    // Beto received it: he cannot cancel it, and nobody can remove a friendship that does not exist.
    expect(await cancelFriendRequest(beto.id, ana.id)).toEqual({
      ok: false,
      error: 'not_allowed'
    });

    expect(await removeFriend(beto.id, ana.id)).toEqual({
      ok: false,
      error: 'not_allowed'
    });

    expect(await getRelation(ana.id, beto.id)).toBe('sent');
  });

  it('deletes the link on reject, cancel and remove, and allows asking again', async () => {
    await sendFriendRequest(ana.id, beto.id);
    expect(await rejectFriendRequest(beto.id, ana.id)).toEqual({ ok: true, relation: 'none' });
    expect(await getRelation(ana.id, beto.id)).toBe('none');

    await sendFriendRequest(ana.id, beto.id);
    expect(await cancelFriendRequest(ana.id, beto.id)).toEqual({ ok: true, relation: 'none' });

    await sendFriendRequest(ana.id, beto.id);
    await acceptFriendRequest(beto.id, ana.id);
    expect(await removeFriend(ana.id, beto.id)).toEqual({ ok: true, relation: 'none' });
    expect(await listFriends(beto.id)).toEqual([]);

    expect((await friendshipEvents()).map((event) => event.content)).toEqual([
      'request',
      'reject',
      'request',
      'cancel',
      'request',
      'accept',
      'remove'
    ]);
  });

  it('gives a new notification for each new request, even after a cancel', async () => {
    await sendFriendRequest(ana.id, beto.id);
    await cancelFriendRequest(ana.id, beto.id);
    await sendFriendRequest(ana.id, beto.id);

    expect(await countNotifications(beto.id, 'FRIEND_REQUEST')).toBe(2);
  });

  it('is refused by the database when the pair is out of order', async () => {
    const [low, high] = ana.id < beto.id ? [ana.id, beto.id] : [beto.id, ana.id];

    await expect(
      prisma.friendship.create({ data: { userAId: high, userBId: low, requesterId: low } })
    ).rejects.toThrow();
  });
});
