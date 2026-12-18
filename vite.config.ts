import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

// Development only: hangs the chat WebSocket on Vite's own HTTP server. In production the
// same function is called by server.js. Loaded through Vite so TypeScript just works.
function chatDevServer(): Plugin {
  return {
    name: 'arenium-chat-dev',
    apply: 'serve',
    configureServer(server) {
      const httpServer = server.httpServer;

      // Vitest also starts a Vite server, without HTTP: no chat there.
      if (!httpServer || process.env.VITEST) return;

      httpServer.once('listening', async () => {
        const devOrigins = [
          ...(server.resolvedUrls?.local ?? []),
          ...(server.resolvedUrls?.network ?? [])
        ].map((url) => url.replace(/\/+$/, ''));

        const { attachChatServer } = await server.ssrLoadModule('/src/lib/server/chat/attach.ts');
        attachChatServer(httpServer, {
          allowedOrigins: process.env.CHAT_ALLOWED_ORIGINS ? undefined : devOrigins
        });
      });
    }
  };
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    chatDevServer(),
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes('node_modules') ? undefined : true
      },
      adapter: adapter()
    })
  ]
});
