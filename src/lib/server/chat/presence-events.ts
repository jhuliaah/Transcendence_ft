import type { WebSocket } from 'ws';
import { listFriendIds } from '../services/friendship';
import { isOnline, sendPresence } from './presence';
import { sendToClient } from './send';
import { getConnection } from './state';

// Only friends are ever told, so nobody else can find out who is online.

export async function handlePresence(socket: WebSocket): Promise<void> {
  const connection = getConnection(socket);

  // Ignore duplicate subscriptions and concurrent requests on the same connection.
  if (!connection || connection.watchesPresence || connection.presenceLoading) return;

  connection.presenceLoading = true;

  try {
    const friends = await listFriendIds(connection.userId);

    // The connection may have closed while the database query was running.
    if (getConnection(socket) !== connection) return;

    connection.watchesPresence = true;

    sendToClient(socket, {
      type: 'presence_snapshot',
      online: friends.filter(isOnline)
    });
  } finally {
    // A failed query leaves the subscription eligible for another attempt.
    connection.presenceLoading = false;
  }
}

// Called when a connection opens or closes. The status is read after the query, so two quick
// changes cannot leave the old one as the last word.
export async function announcePresence(userId: string): Promise<void> {
  try {
    const friends = await listFriendIds(userId);
    const online = isOnline(userId);

    for (const friendId of friends) {
      sendPresence(friendId, { type: 'presence', userId, online });
    }
  } catch (error) {
    console.warn('[chat] could not announce presence:', error);
  }
}
