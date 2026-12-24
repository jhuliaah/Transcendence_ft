import type { ServerMessage } from '../../chat/types';
import { sendToClient } from './send';
import { chatState } from './state';

// Who is online is whoever has at least one open connection. Kept in memory, like the rooms.
// No database here: routes import this file, and their unit tests run without one.

export function isOnline(userId: string): boolean {
  return [...chatState().connections.values()].some((c) => c.userId === userId);
}

// To the connections of one person that asked about presence.
export function sendPresence(toUserId: string, message: ServerMessage): void {
  for (const [socket, connection] of chatState().connections) {
    if (connection.userId === toUserId && connection.watchesPresence) sendToClient(socket, message);
  }
}

// After a friendship starts or ends: each one learns the status of the other, or stops seeing it.
export function refreshPresenceBetween(a: string, b: string, friends: boolean): void {
  sendPresence(a, { type: 'presence', userId: b, online: friends && isOnline(b) });
  sendPresence(b, { type: 'presence', userId: a, online: friends && isOnline(a) });
}
