import type { WebSocket } from 'ws';
import { markChatRead } from '../services/chat-overview';
import { loadHistory } from './store';
import { joinRoom, leaveRoom } from './rooms';
import { isActiveMember } from './rules';
import { sendError, sendToClient } from './send';
import { getConnection } from './state';

export async function handleJoin(socket: WebSocket, communityId: string): Promise<void> {
  const connection = getConnection(socket);
  if (!connection) return;

  if (!(await isActiveMember(connection.userId, communityId))) {
    sendError(socket, 'not_member');
    return;
  }

  // Joined before loading, so nothing published meanwhile is missed. The client drops
  // repeated ids, so an event that arrives both ways is shown once.
  joinRoom(communityId, socket);

  // Checked again now that the connection is in the room: a removal that happened in between
  // did not find it there to cut it, and every later one will.
  if (!(await isActiveMember(connection.userId, communityId))) {
    leaveRoom(communityId, socket);
    sendError(socket, 'not_member');
    return;
  }

  let history;

  try {
    history = await loadHistory(communityId);
  } catch (error) {
    leaveRoom(communityId, socket);
    throw error;
  }

  for (const event of history) {
    sendToClient(socket, { type: 'event', event });
  }

  const last = history.at(-1);
  if (last) await markChatRead([connection.userId], communityId, last.seq);

  sendToClient(socket, { type: 'history_end', communityId });
}
