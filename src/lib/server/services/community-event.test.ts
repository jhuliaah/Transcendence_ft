import { beforeEach, describe, expect, it, vi } from 'vitest';

const { eventCreate, eventFindMany } = vi.hoisted(() => ({
  eventCreate: vi.fn(),
  eventFindMany: vi.fn()
}));

vi.mock('../db', () => ({
  getPrisma: () => ({ communityEvent: { findMany: eventFindMany } })
}));

import {
  getCommunityEvents,
  InvalidCommunityEventError,
  recordCommunityEvent
} from './community-event';

const tx = { communityEvent: { create: eventCreate } };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('recordCommunityEvent', () => {
  it('inserts the event through the given transaction', async () => {
    eventCreate.mockResolvedValue({ id: 'event-1' });

    await recordCommunityEvent(tx as never, {
      communityId: 'community-1',
      actorId: 'user-1',
      type: 'COMMUNITY_DELETED',
      entityType: 'community',
      entityId: 'community-1',
      payload: { name: 'Chess club' }
    });

    expect(eventCreate).toHaveBeenCalledWith({
      data: {
        communityId: 'community-1',
        actorId: 'user-1',
        type: 'COMMUNITY_DELETED',
        entityType: 'community',
        entityId: 'community-1',
        payload: { name: 'Chess club' }
      }
    });
  });

  it('defaults to a system event with an empty payload', async () => {
    await recordCommunityEvent(tx as never, {
      communityId: 'community-1',
      type: 'RULES_CHANGED',
      entityType: 'rules',
      entityId: 'rules-1'
    });

    expect(eventCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: null, payload: {} })
    });
  });

  it.each(['deleted', 'Community Deleted', '', '1_EVENT'])('rejects the type %j', async (type) => {
    await expect(
      recordCommunityEvent(tx as never, {
        communityId: 'community-1',
        type,
        entityType: 'community',
        entityId: 'community-1'
      })
    ).rejects.toBeInstanceOf(InvalidCommunityEventError);

    expect(eventCreate).not.toHaveBeenCalled();
  });

  it.each([{ password: 'x' }, { nested: { sessionToken: 'x' } }, { list: [{ apiKey: 'x' }] }])(
    'rejects sensitive payload %j',
    async (payload) => {
      await expect(
        recordCommunityEvent(tx as never, {
          communityId: 'community-1',
          type: 'SOMETHING_HAPPENED',
          entityType: 'community',
          entityId: 'community-1',
          payload
        })
      ).rejects.toBeInstanceOf(InvalidCommunityEventError);

      expect(eventCreate).not.toHaveBeenCalled();
    }
  );
});

describe('getCommunityEvents', () => {
  it('lists the oldest events first, with a clamped limit', async () => {
    eventFindMany.mockResolvedValue([]);

    await getCommunityEvents('community-1', { limit: 9999 });

    expect(eventFindMany).toHaveBeenCalledWith({
      where: { communityId: 'community-1' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 200
    });
  });

  it('continues after the given event', async () => {
    eventFindMany.mockResolvedValue([]);

    await getCommunityEvents('community-1', { afterId: 'event-9' });

    expect(eventFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 50, cursor: { id: 'event-9' }, skip: 1 })
    );
  });
});
