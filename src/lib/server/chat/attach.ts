import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { MAX_RAW_MESSAGE_BYTES, PING_INTERVAL_MS } from '../../chat/limits';
import { onConnection, type AuthenticatedUser, type ConnectionSession } from './connection';
import { startHeartbeat } from './heartbeat';
import { chatState } from './state';
import { handleUpgrade, isChatPath, readAllowedOrigins } from './upgrade';

export type AttachChatOptions = {
  allowedOrigins?: string[];
  pingIntervalMs?: number;
};

type ConnectionAuth = { user: AuthenticatedUser; session: ConnectionSession };

// Hangs the chat WebSocket on an existing HTTP server. Called by server.js in production and
// by the Vite plugin in development. Returns a function that closes everything.
export function attachChatServer(httpServer: Server, options: AttachChatOptions = {}): () => void {
  const state = chatState();

  // Only once: a second WebSocket server would answer every upgrade twice.
  if (state.wss && state.stop) return state.stop;

  const allowedOrigins = options.allowedOrigins ?? readAllowedOrigins();

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_RAW_MESSAGE_BYTES });

  wss.on('connection', (socket: WebSocket, _request: IncomingMessage, auth: ConnectionAuth) => {
    onConnection(socket, auth.user, auth.session);
  });

  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (!isChatPath(request.url)) {
      // Someone else may want it (Vite's hot reload in dev). If nobody else listens, as in
      // production, close it instead of leaving the socket hanging forever.
      if (httpServer.listenerCount('upgrade') === 1) socket.destroy();
      return;
    }

    handleUpgrade(wss, allowedOrigins, request, socket, head).catch((error: unknown) => {
      console.error('[chat] upgrade failed:', error);
      socket.destroy();
    });
  };

  httpServer.on('upgrade', onUpgrade);

  const stopHeartbeat = startHeartbeat(wss, options.pingIntervalMs ?? PING_INTERVAL_MS);

  const stop = () => {
    httpServer.off('upgrade', onUpgrade);
    stopHeartbeat();

    for (const socket of wss.clients) socket.terminate();
    wss.close();

    state.wss = null;
    state.stop = null;
    state.connections.clear();
    state.rooms.clear();
    state.recentPublishes.clear();
  };

  state.wss = wss;
  state.stop = stop;

  return stop;
}

// server.js runs outside the SvelteKit bundle, so it cannot import this file. The init hook
// leaves the function here for it.
export const CHAT_ATTACH_KEY = Symbol.for('arenium.chat.attach');

export function registerChatAttach(): void {
  (globalThis as Record<symbol, unknown>)[CHAT_ATTACH_KEY] = attachChatServer;
}
