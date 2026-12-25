import type { WebSocket, WebSocketServer } from 'ws';

// What the server knows about one open connection.
export type ConnectionState = {
  userId: string;
  // Hash of the session token (the same id the Session table uses), never the token itself.
  sessionId: string;
  sessionExpiresAt: Date;
  // Communities this connection joined.
  rooms: Set<string>;
  // True once the connection asked to be told about their friends.
  watchesPresence?: boolean;
  // Prevents simultaneous presence requests from querying the database more than once.
  presenceLoading?: boolean;
  // Set to false before each ping; a pong sets it back to true.
  isAlive: boolean;
};

type ChatGlobal = {
  wss: WebSocketServer | null;
  stop: (() => void) | null;
  connections: Map<WebSocket, ConnectionState>;
  // communityId -> connections in that community.
  rooms: Map<string, Set<WebSocket>>;
  // userId -> timestamps of recent publishes (rate limit).
  recentPublishes: Map<string, number[]>;
};

// The chat state lives on globalThis, not in module variables. In dev, Vite can load these
// modules more than once (the dev plugin and SvelteKit, plus HMR); in production the routes
// and server.js reach the same server. A symbol from the global registry is shared by all.
const CHAT_STATE = Symbol.for('arenium.chat.state');

type GlobalWithChat = typeof globalThis & { [CHAT_STATE]?: ChatGlobal };

export function chatState(): ChatGlobal {
  const globalWithChat = globalThis as GlobalWithChat;

  globalWithChat[CHAT_STATE] ??= {
    wss: null,
    stop: null,
    connections: new Map(),
    rooms: new Map(),
    recentPublishes: new Map()
  };

  return globalWithChat[CHAT_STATE];
}

export function getConnection(socket: WebSocket): ConnectionState | undefined {
  return chatState().connections.get(socket);
}
