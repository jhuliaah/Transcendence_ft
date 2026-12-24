import { SvelteSet } from 'svelte/reactivity';
import { RECONNECT_BASE_MS, RECONNECT_MAX_MS } from '../chat/limits';
import { CLOSE_CODES, type ServerMessage } from '../chat/types';

export type PresenceEnvironment = {
  createSocket: () => WebSocket;
  setTimeout: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => void;
};

function browserEnvironment(): PresenceEnvironment {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';

  return {
    createSocket: () => new WebSocket(`${protocol}//${location.host}/ws`),
    setTimeout: (callback, ms) => setTimeout(callback, ms),
    clearTimeout: (timer) => clearTimeout(timer)
  };
}

// The connection that keeps a logged-in person online on every page, and what it learns about
// their friends. One for the whole app; it only connects in the browser.
export class PresenceStore {
  // False until the server answered, so pages do not call "offline" what they do not know yet.
  ready = $state(false);
  #online = new SvelteSet<string>();
  #env: PresenceEnvironment | null;
  #socket: WebSocket | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #attempts = 0;

  constructor(env?: PresenceEnvironment) {
    this.#env = env ?? null;
  }

  isOnline(userId: string): boolean {
    return this.#online.has(userId);
  }

  connect(): void {
    this.#env ??= browserEnvironment();
    const socket = this.#env.createSocket();
    this.#socket = socket;

    socket.addEventListener('open', () => {
      if (this.#socket === socket) socket.send(JSON.stringify({ type: 'presence' }));
    });
    socket.addEventListener('message', (message: MessageEvent) => {
      if (this.#socket === socket && typeof message.data === 'string') this.#read(message.data);
    });
    socket.addEventListener('close', (event: CloseEvent) => {
      if (this.#socket !== socket) return;
      this.#socket = null;
      this.#forget();
      if (event.code !== CLOSE_CODES.SESSION_ENDED) this.#reconnect();
    });
  }

  disconnect(): void {
    if (this.#timer) this.#env?.clearTimeout(this.#timer);
    this.#timer = null;

    const socket = this.#socket;
    this.#socket = null;
    socket?.close(1000, 'left');
    this.#forget();
  }

  #reconnect(): void {
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** this.#attempts, RECONNECT_MAX_MS);
    this.#attempts += 1;
    this.#timer = this.#env!.setTimeout(() => this.connect(), delay);
  }

  #forget(): void {
    this.ready = false;
    this.#online.clear();
  }

  #read(text: string): void {
    let message: ServerMessage;

    try {
      message = JSON.parse(text) as ServerMessage;
    } catch {
      return;
    }

    if (message.type === 'presence_snapshot') {
      this.#online.clear();
      for (const id of message.online) this.#online.add(id);
      this.ready = true;
      this.#attempts = 0;
    } else if (message.type === 'presence') {
      if (message.online) this.#online.add(message.userId);
      else this.#online.delete(message.userId);
    }
  }
}

export const presence = new PresenceStore();
