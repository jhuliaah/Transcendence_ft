import type { RawData, WebSocket } from 'ws';
import { handleJoin } from './join';
import { parseClientMessage } from './parse';
import { isOnline } from './presence';
import { announcePresence, handlePresence } from './presence-events';
import { handlePublish } from './publish';
import { leaveAllRooms } from './rooms';
import { sendError } from './send';
import { chatState } from './state';

export type AuthenticatedUser = { id: string };
export type ConnectionSession = { id: string; expiresAt: Date };

export function onConnection(
  socket: WebSocket,
  user: AuthenticatedUser,
  session: ConnectionSession
): void {
  const wasOnline = isOnline(user.id);

  chatState().connections.set(socket, {
    userId: user.id,
    sessionId: session.id,
    sessionExpiresAt: session.expiresAt,
    rooms: new Set(),
    isAlive: true
  });

  // Only the first connection changes anything: other tabs find the person already online.
  if (!wasOnline) void announcePresence(user.id);

  socket.on('message', (data, isBinary) => {
    void onClientMessage(socket, data, isBinary);
  });
  socket.on('close', () => onClose(socket));
  socket.on('pong', () => {
    const connection = chatState().connections.get(socket);
    if (connection) connection.isAlive = true;
  });
  // Without a listener, an 'error' event would crash the whole process.
  socket.on('error', (error) => console.warn('[chat] connection error:', error.message));
}

// The receptionist: reads the message and forwards it. The try/catch is what keeps one bad
// connection from taking the server down.
export async function onClientMessage(
  socket: WebSocket,
  data: RawData,
  isBinary: boolean
): Promise<void> {
  let ref: string | undefined;

  try {
    const parsed = parseClientMessage(data, isBinary);

    if (!parsed.ok) {
      sendError(socket, parsed.error.code, parsed.error.ref);
      return;
    }

    const message = parsed.value;

    if (message.type === 'join') {
      await handleJoin(socket, message.communityId);
    } else if (message.type === 'presence') {
      await handlePresence(socket);
    } else {
      ref = message.ref;
      await handlePublish(socket, message.event, message.ref);
    }
  } catch (error) {
    sendError(socket, 'server_error', ref, error);
  }
}

export function onClose(socket: WebSocket): void {
  const state = chatState();
  const connection = state.connections.get(socket);

  leaveAllRooms(socket);
  state.connections.delete(socket);

  // With no connection left, the user is offline: tell the friends and forget the rate limit.
  if (connection && !isOnline(connection.userId)) {
    state.recentPublishes.delete(connection.userId);
    void announcePresence(connection.userId);
  }
}
