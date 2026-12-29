import { describe, expect, it, vi } from 'vitest';
import { ChatStore, type ChatEnvironment } from './chat-store.svelte';
import type { ChatEvent } from './types';

const COMMUNITY = 'ckcommunity0000000000000001';
const ME = 'user-me';

class FakeSocket extends EventTarget {
  sent: unknown[] = [];
  closed: { code?: number } | null = null;

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }

  close(code?: number) {
    this.closed = { code };
  }

  open() {
    this.dispatchEvent(new Event('open'));
  }

  receive(message: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  }

  drop(code = 1006) {
    this.dispatchEvent(new CloseEvent('close', { code }));
  }
}

function setup() {
  const sockets: FakeSocket[] = [];
  const timers: { callback: () => void; ms: number }[] = [];
  let id = 0;

  const env: ChatEnvironment = {
    url: 'ws://test/ws',
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    randomId: () => `ref-${++id}`,
    setTimeout: (callback, ms) => {
      timers.push({ callback, ms });
      return timers.length as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout: vi.fn()
  };

  const chat = new ChatStore(COMMUNITY, ME, env);
  return { chat, sockets, timers };
}

function chatEvent(seq: number, overrides: Partial<ChatEvent> = {}): ChatEvent {
  return {
    id: `event-${seq}`,
    seq,
    authorId: 'someone',
    kind: 1,
    tags: [['h', COMMUNITY]],
    content: `message ${seq}`,
    createdAt: new Date(seq * 1000).toISOString(),
    ...overrides
  };
}

function goLive() {
  const ctx = setup();
  ctx.chat.connectChat();
  ctx.sockets[0].open();
  ctx.sockets[0].receive({ type: 'history_end', communityId: COMMUNITY });
  return ctx;
}

describe('ChatStore', () => {
  it('joins the community when the connection opens, and is live after the history', () => {
    const { chat, sockets } = setup();

    chat.connectChat();
    expect(chat.status).toBe('connecting');

    sockets[0].open();
    expect(chat.status).toBe('loading_history');
    expect(sockets[0].sent).toEqual([{ type: 'join', communityId: COMMUNITY }]);

    sockets[0].receive({ type: 'event', event: chatEvent(1) });
    sockets[0].receive({ type: 'history_end', communityId: COMMUNITY });

    expect(chat.status).toBe('live');
    expect(chat.events.map((event) => event.id)).toEqual(['event-1']);
  });

  it('keeps events in order and drops repeated ones', () => {
    const { chat } = setup();

    chat.addEvent(chatEvent(2));
    chat.addEvent(chatEvent(1));
    chat.addEvent(chatEvent(3));
    chat.addEvent(chatEvent(2));

    expect(chat.events.map((event) => event.seq)).toEqual([1, 2, 3]);
  });

  it('ignores a message that is not JSON or of an unknown type', () => {
    const { chat } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    chat.onServerMessage('{not json');
    chat.onServerMessage(JSON.stringify({ type: 'whatever' }));

    expect(chat.events).toEqual([]);
    warn.mockRestore();
  });

  it('sends a draft with a ref and clears the pending message when it comes back', () => {
    const { chat, sockets } = goLive();

    expect(chat.sendChatMessage('  olá  ')).toEqual({ ok: true });

    expect(sockets[0].sent.at(-1)).toEqual({
      type: 'event',
      ref: 'ref-1',
      event: { kind: 1, tags: [['h', COMMUNITY]], content: 'olá' }
    });
    expect(chat.pending).toEqual([{ ref: 'ref-1', content: 'olá', status: 'sending' }]);

    sockets[0].receive({ type: 'event', event: chatEvent(5, { authorId: ME, content: 'olá' }) });

    expect(chat.pending).toEqual([]);
    expect(chat.events).toHaveLength(1);
  });

  it('marks a pending message as failed when the server refuses it', () => {
    const { chat, sockets } = goLive();

    chat.sendChatMessage('spam');
    sockets[0].receive({ type: 'error', code: 'rate_limited', message: 'x', ref: 'ref-1' });

    expect(chat.pending[0].status).toBe('failed');
    expect(chat.error).toMatch(/muitas mensagens/);
  });

  it('refuses empty text and sending while offline, without touching the socket', () => {
    const { chat, sockets } = setup();
    chat.connectChat();

    expect(chat.sendChatMessage('   ').ok).toBe(false);
    expect(chat.sendChatMessage('oi').ok).toBe(false);
    expect(sockets[0].sent).toEqual([]);
  });

  it('reconnects with a delay that doubles up to a ceiling', () => {
    const { chat, sockets, timers } = setup();

    chat.connectChat();
    for (let i = 0; i < 7; i++) {
      sockets.at(-1)?.drop();
      timers.at(-1)?.callback();
    }

    expect(timers.map((timer) => timer.ms)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
    expect(chat.status).toBe('connecting');
  });

  it('starts counting from 1 s again after a successful reconnect', () => {
    const { sockets, timers } = goLive();

    sockets[0].drop();
    timers[0].callback();
    sockets[1].open();
    sockets[1].receive({ type: 'history_end', communityId: COMMUNITY });
    sockets[1].drop();

    expect(timers.map((timer) => timer.ms)).toEqual([1000, 1000]);
  });

  it('does not reconnect after leaving the page or when the session ended', () => {
    const left = setup();
    left.chat.connectChat();
    left.chat.disconnectChat();
    left.sockets[0].drop(1000);
    expect(left.timers).toEqual([]);
    expect(left.sockets[0].closed).toEqual({ code: 1000 });

    const ended = setup();
    ended.chat.connectChat();
    ended.sockets[0].drop(4001);
    expect(ended.timers).toEqual([]);
    expect(ended.chat.error).toMatch(/sessão/);
  });

  it('stops when removed from the community', () => {
    const { chat, sockets, timers } = goLive();

    sockets[0].receive({ type: 'error', code: 'not_member', message: 'x' });

    expect(chat.status).toBe('offline');
    expect(sockets[0].closed).not.toBeNull();
    expect(timers).toEqual([]);
    expect(chat.error).toMatch(/não é membro/);
  });
});
