import type { WebSocket } from 'ws';
import { chatState, getConnection } from './state';

// In-memory map of community -> connections. Known limit: works with a single Node process,
// which is all this project runs.

export function joinRoom(communityId: string, socket: WebSocket): void {
  const { rooms } = chatState();
  let room = rooms.get(communityId);

  if (!room) {
    room = new Set();
    rooms.set(communityId, room);
  }

  room.add(socket);
  getConnection(socket)?.rooms.add(communityId);
}

export function leaveRoom(communityId: string, socket: WebSocket): void {
  const { rooms } = chatState();
  const room = rooms.get(communityId);

  room?.delete(socket);
  if (room?.size === 0) rooms.delete(communityId);

  getConnection(socket)?.rooms.delete(communityId);
}

export function leaveAllRooms(socket: WebSocket): void {
  const connection = getConnection(socket);
  if (!connection) return;

  for (const communityId of [...connection.rooms]) {
    leaveRoom(communityId, socket);
  }
}

export function roomConnections(communityId: string): ReadonlySet<WebSocket> {
  return chatState().rooms.get(communityId) ?? new Set();
}
