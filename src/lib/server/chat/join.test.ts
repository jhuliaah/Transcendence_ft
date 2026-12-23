// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';

const { isActiveMember, loadHistory, markChatRead } = vi.hoisted(() => ({
  isActiveMember: vi.fn(),
  loadHistory: vi.fn(),
  markChatRead: vi.fn()
}));

vi.mock('./rules', () => ({ isActiveMember }));
vi.mock('./store', () => ({ loadHistory }));
vi.mock('../services/chat-overview', () => ({ markChatRead }));

import { disconnectUser } from './disconnect';
import { handleJoin } from './join';
import { roomConnections } from './rooms';
import { chatState } from './state';

const socket = { readyState: 1, send: vi.fn() } as unknown as WebSocket;

beforeEach(() => {
  vi.clearAllMocks();
  loadHistory.mockResolvedValue([]);
  chatState().connections.set(socket, {
    userId: 'user',
    sessionId: 'session',
    rooms: new Set()
  } as never);
});

it('does not keep in the room someone removed while the join was being checked', async () => {
  // The removal commits and cuts the chat right after the first check, before the room.
  isActiveMember.mockImplementationOnce(async () => {
    disconnectUser('user', 'community');
    return true;
  });
  isActiveMember.mockResolvedValue(false);

  await handleJoin(socket, 'community');

  expect([...roomConnections('community')]).toEqual([]);
  expect(loadHistory).not.toHaveBeenCalled();
});
