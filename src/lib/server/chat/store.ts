import { HISTORY_LIMIT } from '../../chat/limits';
import type { ChatEvent, EventDraft, Result } from '../../chat/types';
import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';
import { lockCommunity } from '../services/community-lifecycle';

type EventRow = {
  id: string;
  seq: number;
  authorId: string;
  kind: number;
  tags: Prisma.JsonValue;
  content: string;
  createdAt: Date;
};

function toChatEvent(row: EventRow): ChatEvent {
  return {
    id: row.id,
    seq: row.seq,
    authorId: row.authorId,
    kind: row.kind,
    // Only validated tags (a list of lists of text) are ever written.
    tags: row.tags as string[][],
    content: row.content,
    createdAt: row.createdAt.toISOString()
  };
}

// The latest messages of a community, oldest first. Only kind 1: the governance events
// (proposals, votes, results) are not chat messages and have their own presentation.
export async function loadHistory(
  communityId: string,
  limit: number = HISTORY_LIMIT
): Promise<ChatEvent[]> {
  const rows = await getPrisma().event.findMany({
    where: { communityId, kind: 1 },
    orderBy: { seq: 'desc' },
    take: limit
  });

  return rows.reverse().map(toChatEvent);
}

// Saves through Prisma only: no SQL is ever built from user text.
//
// The community row is locked (shared) and the membership is checked again inside the
// transaction, so a message can never be saved after the community was removed: a removal
// waits for this insert, or this insert sees the removal and stops. Text messages (kind 1)
// have no summary table, so the event row is the only write.
export async function saveEvent(
  draft: EventDraft,
  authorId: string,
  communityId: string
): Promise<Result<ChatEvent>> {
  return getPrisma().$transaction(async (tx) => {
    const community = await lockCommunity(tx, communityId);

    if (community.state !== 'ACTIVE') {
      return { ok: false, error: 'not_member' } as const;
    }

    const membership = await tx.communityMembership.findFirst({
      where: { userId: authorId, communityId, status: 'ACTIVE' },
      select: { id: true }
    });

    if (!membership) {
      return { ok: false, error: 'not_member' } as const;
    }

    const row = await tx.event.create({
      data: {
        communityId,
        authorId,
        kind: draft.kind,
        tags: draft.tags,
        content: draft.content
      }
    });

    return { ok: true, value: toChatEvent(row) } as const;
  });
}
