import type { WebSocketServer } from 'ws';
import { PING_INTERVAL_MS } from '../../chat/limits';
import { CLOSE_CODES } from '../../chat/types';
import { chatState } from './state';

// Every interval: a connection that did not answer the last ping is dead and is cut
// (onClose cleans up); the others get a new ping. It also keeps nginx from closing an idle
// chat after 60 s, and ends connections whose session expired.
export function startHeartbeat(
  wss: WebSocketServer,
  intervalMs: number = PING_INTERVAL_MS
): () => void {
  const timer = setInterval(() => {
    const now = new Date();

    for (const socket of wss.clients) {
      const connection = chatState().connections.get(socket);
      if (!connection) continue;

      if (connection.sessionExpiresAt <= now) {
        socket.close(CLOSE_CODES.SESSION_ENDED, 'session ended');
        continue;
      }

      if (!connection.isAlive) {
        socket.terminate();
        continue;
      }

      connection.isAlive = false;
      socket.ping();
    }
  }, intervalMs);

  // The timer alone must not keep the process running.
  timer.unref();

  return () => clearInterval(timer);
}
