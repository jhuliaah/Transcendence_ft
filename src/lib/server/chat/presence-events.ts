import type { WebSocket } from 'ws';
import { listFriendIds } from '../services/friendship';
import { isOnline, sendPresence } from './presence';
import { sendToClient } from './send';
import { getConnection } from './state';

// Only friends are ever told, so nobody else can find out who is online.

export async function handlePresence(socket: WebSocket): Promise<void> {
  const connection = getConnection(socket);
  // Once per connection, so repeating the message cannot be used to load the database.
  if (!connection || connection.watchesPresence) return;

  connection.watchesPresence = true;
  const friends = await listFriendIds(connection.userId);

  sendToClient(socket, { type: 'presence_snapshot', online: friends.filter(isOnline) });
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
