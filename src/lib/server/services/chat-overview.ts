import type { ChatConversation } from '../../chat/types';
import { getPrisma } from '../db';

// The communities where the user is an active member (removed ones excluded), each with its
// latest message, most recent conversation first, like a WhatsApp chat list.
export async function listChatConversations(userId: string): Promise<ChatConversation[]> {
  const [memberships, unread] = await Promise.all([findMemberships(userId), countUnread(userId)]);
  return memberships
    .map(({ community }) => {
      const last = community.events[0];

      return {
        id: community.id,
        name: community.name,
        sortKey: (last?.createdAt ?? community.createdAt).getTime(),
        lastMessage: last
          ? {
              content: last.content,
              createdAt: last.createdAt,
              authorId: last.authorId,
              authorName: last.author.name
            }
          : null
      };
    })
    .sort((a, b) => b.sortKey - a.sortKey || a.name.localeCompare(b.name))
    .map((conversation) => ({
      id: conversation.id,
      name: conversation.name,
      unreadCount: unread.get(conversation.id) ?? 0,
      lastMessage: conversation.lastMessage
    }));
}

function findMemberships(userId: string) {
  return getPrisma().communityMembership.findMany({
    where: { userId, status: 'ACTIVE', community: { deletedAt: null } },
    select: {
      community: {
        select: {
          id: true,
          name: true,
          createdAt: true,
          events: {
            // The preview is the last message: votes and results are not messages.
            where: { kind: 1 },
            orderBy: { seq: 'desc' },
            take: 1,
            select: {
              content: true,
              createdAt: true,
              authorId: true,
              author: { select: { name: true } }
            }
          }
        }
      }
    }
  });
}

// One query for every community. Messages sent before the person joined are history, not news.
async function countUnread(userId: string): Promise<Map<string, number>> {
  const rows = await getPrisma().$queryRaw<{ communityId: string; unread: number }[]>`
    SELECT m."communityId", COUNT(e."id")::int AS "unread"
    FROM "CommunityMembership" AS m
    JOIN "Event" AS e
      ON e."communityId" = m."communityId"
      AND e."seq" > m."lastReadSeq"
      AND e."kind" = 1
      AND e."authorId" <> m."userId"
      AND e."createdAt" >= COALESCE(m."joinedAt", m."createdAt")
    WHERE m."userId" = ${userId} AND m."status" = 'ACTIVE'
    GROUP BY m."communityId"
  `;

  return new Map(rows.map((row) => [row.communityId, row.unread]));
}

// Everyone in `userIds` has this chat open and has seen up to `seq`. It never goes back, and a
// failure here must not affect the chat: the worst case is a message counted as unread.
export async function markChatRead(
  userIds: string[],
  communityId: string,
  seq: number
): Promise<void> {
  try {
    // A membership held by a write in progress is skipped, never waited for: waiting kept
    // database connections busy and deadlocked with the other marks, and messages were lost
    // in bursts. The next message, or opening the conversation again, marks it.
    await getPrisma().$executeRaw`
      UPDATE "CommunityMembership" SET "lastReadSeq" = ${seq}
      WHERE "id" IN (
        SELECT "id" FROM "CommunityMembership"
        WHERE "communityId" = ${communityId} AND "userId" = ANY(${userIds})
          AND "status" = 'ACTIVE' AND "lastReadSeq" < ${seq}
        ORDER BY "id"
        FOR NO KEY UPDATE SKIP LOCKED
      )
    `;
  } catch (error) {
    console.error('[chat] could not mark messages as read:', error);
  }
}
