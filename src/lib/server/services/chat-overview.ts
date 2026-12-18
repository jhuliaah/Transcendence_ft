import type { ChatConversation } from '../../chat/types';
import { getPrisma } from '../db';

// The communities where the user is an active member (removed ones excluded), each with its
// latest message, most recent conversation first, like a WhatsApp chat list.
export async function listChatConversations(userId: string): Promise<ChatConversation[]> {
  const memberships = await getPrisma().communityMembership.findMany({
    where: { userId, status: 'ACTIVE', community: { deletedAt: null } },
    select: {
      community: {
        select: {
          id: true,
          name: true,
          createdAt: true,
          events: {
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
      lastMessage: conversation.lastMessage
    }));
}
