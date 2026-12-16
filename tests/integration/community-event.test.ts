// @vitest-environment node

import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import {
  getCommunityEvents,
  recordCommunityEvent
} from '../../src/lib/server/services/community-event';

const prisma = getPrisma();

// Events can never be deleted, so every test uses its own community id instead of cleaning up.
const newCommunityId = () => `event-test-${randomUUID()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe('community event log', () => {
  it('returns the events of a community in chronological order', async () => {
    const communityId = newCommunityId();

    await prisma.$transaction(async (tx) => {
      for (const type of ['FIRST_EVENT', 'SECOND_EVENT', 'THIRD_EVENT']) {
        await recordCommunityEvent(tx, {
          communityId,
          type,
          entityType: 'community',
          entityId: communityId
        });
      }
    });

    const events = await getCommunityEvents(communityId);

    expect(events.map((event) => event.type)).toEqual([
      'FIRST_EVENT',
      'SECOND_EVENT',
      'THIRD_EVENT'
    ]);
  });

  it('keeps events of other communities out of the history', async () => {
    const communityId = newCommunityId();
    const otherId = newCommunityId();

    await prisma.$transaction(async (tx) => {
      await recordCommunityEvent(tx, {
        communityId,
        type: 'MINE',
        entityType: 'community',
        entityId: communityId
      });
      await recordCommunityEvent(tx, {
        communityId: otherId,
        type: 'THEIRS',
        entityType: 'community',
        entityId: otherId
      });
    });

    expect((await getCommunityEvents(communityId)).map((e) => e.type)).toEqual(['MINE']);
  });

  it('pages through the history with afterId', async () => {
    const communityId = newCommunityId();

    await prisma.$transaction(async (tx) => {
      for (const type of ['EVENT_A', 'EVENT_B', 'EVENT_C']) {
        await recordCommunityEvent(tx, {
          communityId,
          type,
          entityType: 'community',
          entityId: communityId
        });
      }
    });

    const firstPage = await getCommunityEvents(communityId, { limit: 2 });
    const secondPage = await getCommunityEvents(communityId, {
      limit: 2,
      afterId: firstPage[1].id
    });

    expect(firstPage.map((e) => e.type)).toEqual(['EVENT_A', 'EVENT_B']);
    expect(secondPage.map((e) => e.type)).toEqual(['EVENT_C']);
  });

  it('stores the actor and payload, and allows system events without an actor', async () => {
    const communityId = newCommunityId();

    await prisma.$transaction(async (tx) => {
      await recordCommunityEvent(tx, {
        communityId,
        actorId: 'some-user',
        type: 'BY_USER',
        entityType: 'rules',
        entityId: 'rules-1',
        payload: { version: 2, tags: ['a', 'b'] }
      });
      await recordCommunityEvent(tx, {
        communityId,
        type: 'BY_SYSTEM',
        entityType: 'rules',
        entityId: 'rules-1'
      });
    });

    const [byUser, bySystem] = await getCommunityEvents(communityId);

    expect(byUser).toMatchObject({
      actorId: 'some-user',
      entityType: 'rules',
      entityId: 'rules-1',
      payload: { version: 2, tags: ['a', 'b'] }
    });
    expect(bySystem).toMatchObject({ actorId: null, payload: {} });
  });

  it('does not persist the event when the surrounding transaction rolls back', async () => {
    const communityId = newCommunityId();

    await expect(
      prisma.$transaction(async (tx) => {
        await recordCommunityEvent(tx, {
          communityId,
          type: 'WILL_ROLL_BACK',
          entityType: 'community',
          entityId: communityId
        });

        throw new Error('domain operation failed');
      })
    ).rejects.toThrow('domain operation failed');

    expect(await getCommunityEvents(communityId)).toEqual([]);
  });

  it('refuses to update or delete an event, even through raw SQL', async () => {
    const communityId = newCommunityId();

    const event = await prisma.$transaction((tx) =>
      recordCommunityEvent(tx, {
        communityId,
        type: 'IMMUTABLE_EVENT',
        entityType: 'community',
        entityId: communityId
      })
    );

    await expect(
      prisma.communityEvent.update({ where: { id: event.id }, data: { type: 'CHANGED' } })
    ).rejects.toThrow(/append-only/);
    await expect(prisma.communityEvent.delete({ where: { id: event.id } })).rejects.toThrow(
      /append-only/
    );
    await expect(
      prisma.$executeRaw`DELETE FROM "CommunityEvent" WHERE id = ${event.id}`
    ).rejects.toThrow(/append-only/);

    expect(await getCommunityEvents(communityId)).toHaveLength(1);
  });
});
