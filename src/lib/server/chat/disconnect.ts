import type { WebSocket } from 'ws';
import { CLOSE_CODES } from '../../chat/types';
import { leaveRoom } from './rooms';
import { sendError } from './send';
import { chatState } from './state';

// The only place where the rest of the app touches the chat. Kept apart from connection.ts,
// so routes import it without loading the database code or the `ws` library.

function socketsOf(predicate: (userId: string, sessionId: string) => boolean): WebSocket[] {
  return [...chatState().connections]
    .filter(([, connection]) => predicate(connection.userId, connection.sessionId))
    .map(([socket]) => socket);
}

// Without a community (logout, expired session): closes every connection of the user.
// With a community (left or removed): takes the user out of that community only, and tells
// the client, which stops showing that chat.
export function disconnectUser(userId: string, communityId?: string): void {
  for (const socket of socketsOf((id) => id === userId)) {
    if (communityId === undefined) {
      socket.close(CLOSE_CODES.SESSION_ENDED, 'session ended');
    } else if (chatState().connections.get(socket)?.rooms.has(communityId)) {
      leaveRoom(communityId, socket);
      sendError(socket, 'not_member');
    }
  }
}

// Logout ends one session, so only the connections opened with it are closed: the same
// user logged in on another device keeps chatting.
// `sessionId` is the hashed token, the same id the Session table uses.
export function disconnectSession(sessionId: string): void {
  for (const socket of socketsOf((_userId, id) => id === sessionId)) {
    socket.close(CLOSE_CODES.SESSION_ENDED, 'session ended');
  }
}

// A removed community: everyone in it is taken out.
export function disconnectCommunity(communityId: string): void {
  for (const socket of [...(chatState().rooms.get(communityId) ?? [])]) {
    leaveRoom(communityId, socket);
    sendError(socket, 'not_member');
  }
}
