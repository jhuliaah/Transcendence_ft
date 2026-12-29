// Production entry point: the SvelteKit server built by adapter-node, plus the chat WebSocket
// on the same HTTP server. Importing build/index.js starts listening and runs the init hook,
// which leaves attachChatServer on globalThis (see src/hooks.server.ts).
import process from 'node:process';
import { server } from './build/index.js';

const attachChatServer = globalThis[Symbol.for('arenium.chat.attach')];

if (typeof attachChatServer !== 'function') {
  console.error('[chat] attachChatServer was not registered by the init hook');
  process.exit(1);
}

let stopChat;

try {
  stopChat = attachChatServer(server);
} catch (error) {
  // For example, no allowed origin configured: refuse to run rather than accept any origin.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

// adapter-node emits this after closing the HTTP server on SIGTERM/SIGINT.
process.on('sveltekit:shutdown', () => stopChat());
