import type { WebSocket } from 'ws';
import { COMMUNITY_TAG, REPLY_TAG } from '../../chat/limits';
import type { ChatEvent, EventDraft } from '../../chat/types';
import { findTagValue } from '../../chat/validate';
import { markChatRead } from '../services/chat-overview';
import { checkRateLimit } from './rate-limit';
import { roomConnections } from './rooms';
import { checkReplyTarget, isActiveMember } from './rules';
import { sendError, sendToClient } from './send';
import { getConnection } from './state';
import { saveEvent } from './store';

// The conductor of a publication: nothing is broadcast before it is saved. Database errors go
// up to onClientMessage, which answers server_error with the same ref.
export async function handlePublish(
  socket: WebSocket,
  draft: EventDraft,
  ref?: string
): Promise<void> {
  const connection = getConnection(socket);
  if (!connection) return;

  if (!checkRateLimit(connection.userId, Date.now())) {
    sendError(socket, 'rate_limited', ref);
    return;
  }

  const communityId = findTagValue(draft.tags, COMMUNITY_TAG);

  if (!communityId) {
    sendError(socket, 'missing_community', ref);
    return;
  }

  // The author is always the user of the connection, never something from the message.
  if (!(await isActiveMember(connection.userId, communityId))) {
    sendError(socket, 'not_member', ref);
    return;
  }

  const replyTo = findTagValue(draft.tags, REPLY_TAG);

  if (replyTo && !(await checkReplyTarget(replyTo, communityId))) {
    sendError(socket, 'bad_reply', ref);
    return;
  }

  const saved = await saveEvent(draft, connection.userId, communityId);

  if (!saved.ok) {
    sendError(socket, saved.error, ref);
    return;
  }

  broadcastEvent(communityId, saved.value);

  // Whoever is in the room has just seen it.
  const readers = new Set<string>();
  for (const reader of roomConnections(communityId)) {
    const userId = getConnection(reader)?.userId;
    if (userId) readers.add(userId);
  }
  await markChatRead([...readers], communityId, saved.value.seq);
}

// Includes the sender: receiving the event is the sender's confirmation.
export function broadcastEvent(communityId: string, event: ChatEvent): void {
  for (const socket of roomConnections(communityId)) {
    sendToClient(socket, { type: 'event', event });
  }
}
