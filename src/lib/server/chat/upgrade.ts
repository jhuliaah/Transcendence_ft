import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { WebSocketServer } from 'ws';
import { hashSessionToken, validateSession } from '../services/auth';

export const CHAT_PATH = '/ws';
const SESSION_COOKIE = 'session';

// Reads the session token from a Cookie header ("a=1; session=abc").
export function readSessionToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;

  for (const pair of cookieHeader.split(';')) {
    const separator = pair.indexOf('=');
    if (separator === -1) continue;

    if (pair.slice(0, separator).trim() !== SESSION_COOKIE) continue;

    const value = pair.slice(separator + 1).trim();

    try {
      return decodeURIComponent(value) || null;
    } catch {
      return null;
    }
  }

  return null;
}

// The browser sends the session cookie with any WebSocket, even one opened by another site.
// Checking Origin is what stops a malicious page from chatting in the user's name.
export function isAllowedOrigin(origin: string | undefined, allowed: readonly string[]): boolean {
  return origin !== undefined && allowed.includes(origin);
}

// CHAT_ALLOWED_ORIGINS="https://localhost,https://example.org", or ORIGIN (adapter-node).
// Missing: throws, so the server refuses to start instead of accepting any origin.
export function readAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const origins = (env.CHAT_ALLOWED_ORIGINS ?? env.ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error('[chat] CHAT_ALLOWED_ORIGINS (or ORIGIN) must be set, e.g. https://localhost');
  }

  return origins;
}

function reject(socket: Duplex, status: number, reason: string): void {
  if (socket.destroyed) return;

  socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

export function isChatPath(url: string | undefined): boolean {
  return new URL(url ?? '/', 'http://localhost').pathname === CHAT_PATH;
}

// The door: only a logged-in user from an allowed origin becomes a WebSocket.
export async function handleUpgrade(
  wss: WebSocketServer,
  allowedOrigins: readonly string[],
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer
): Promise<void> {
  // Not ours (for example, Vite's hot reload): leave it alone, do not close it.
  if (!isChatPath(request.url)) return;

  // An error on the raw socket while we wait for the database must not crash the process.
  socket.on('error', () => socket.destroy());

  if (!isAllowedOrigin(request.headers.origin, allowedOrigins)) {
    reject(socket, 403, 'Forbidden');
    return;
  }

  const token = readSessionToken(request.headers.cookie);

  if (!token) {
    reject(socket, 401, 'Unauthorized');
    return;
  }

  let session;

  try {
    session = await validateSession(token);
  } catch (error) {
    console.error('[chat] session validation failed:', error);
    reject(socket, 503, 'Service Unavailable');
    return;
  }

  if (!session) {
    reject(socket, 401, 'Unauthorized');
    return;
  }

  // The client may have given up while we waited.
  if (socket.destroyed) return;

  const auth = {
    user: { id: session.user.id },
    session: { id: hashSessionToken(token), expiresAt: session.expiresAt }
  };

  wss.handleUpgrade(request, socket, head, (connection) => {
    wss.emit('connection', connection, request, auth);
  });
}
