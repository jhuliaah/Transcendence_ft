import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';

import { disconnectCommunity, disconnectSession, disconnectUser } from './disconnect';
import { joinRoom, leaveAllRooms, roomConnections } from './rooms';
import { chatState } from './state';

function fakeSocket(userId: string, sessionId = `hash:${userId}`) {
  const socket = { readyState: 1, send: vi.fn(), close: vi.fn() } as unknown as WebSocket;

  chatState().connections.set(socket, {
    userId,
    sessionId,
    sessionExpiresAt: new Date(Date.now() + 60_000),
    rooms: new Set(),
    isAlive: true
  });

  return socket;
}

function sentMessages(socket: WebSocket) {
  return vi.mocked(socket.send).mock.calls.map(([data]) => JSON.parse(String(data)));
}

afterEach(() => {
  chatState().connections.clear();
  chatState().rooms.clear();
});

describe('rooms', () => {
  it('joins, lists and leaves every room of a connection', () => {
    const socket = fakeSocket('u1');

    joinRoom('c1', socket);
    joinRoom('c2', socket);

    expect([...roomConnections('c1')]).toEqual([socket]);
    expect(chatState().connections.get(socket)?.rooms).toEqual(new Set(['c1', 'c2']));

    leaveAllRooms(socket);

    expect(roomConnections('c1').size).toBe(0);
    // Empty rooms are deleted, not kept around.
    expect(chatState().rooms.size).toBe(0);
  });
});

describe('disconnect', () => {
  it('takes a user out of one community and tells the client, without closing', () => {
    const socket = fakeSocket('u1');
    joinRoom('c1', socket);
    joinRoom('c2', socket);

    disconnectUser('u1', 'c1');

    expect(roomConnections('c1').size).toBe(0);
    expect(roomConnections('c2').size).toBe(1);
    expect(socket.close).not.toHaveBeenCalled();
    expect(sentMessages(socket)).toEqual([expect.objectContaining({ code: 'not_member' })]);
  });

  it('closes every connection of a user', () => {
    const first = fakeSocket('u1');
    const second = fakeSocket('u1', 'hash:other-device');
    const other = fakeSocket('u2');

    disconnectUser('u1');

    expect(first.close).toHaveBeenCalledWith(4001, 'session ended');
    expect(second.close).toHaveBeenCalledWith(4001, 'session ended');
    expect(other.close).not.toHaveBeenCalled();
  });

  it('closes only the connections of the session that logged out', () => {
    const thisDevice = fakeSocket('u1', 'hash:token-a');
    const otherDevice = fakeSocket('u1', 'hash:token-b');

    disconnectSession('hash:token-a');

    expect(thisDevice.close).toHaveBeenCalled();
    expect(otherDevice.close).not.toHaveBeenCalled();
  });

  it('empties a removed community', () => {
    const first = fakeSocket('u1');
    const second = fakeSocket('u2');
    joinRoom('c1', first);
    joinRoom('c1', second);

    disconnectCommunity('c1');

    expect(roomConnections('c1').size).toBe(0);
    expect(sentMessages(first)).toEqual([expect.objectContaining({ code: 'not_member' })]);
  });
});
