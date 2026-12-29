import { COMMUNITY_TAG, RECONNECT_BASE_MS, RECONNECT_MAX_MS, REPLY_TAG } from './limits';
import { CLOSE_CODES, type ChatEvent, type ErrorCode, type ServerMessage } from './types';
import { validateEventShape } from './validate';

export type ChatStatus = 'idle' | 'connecting' | 'loading_history' | 'live' | 'offline';

export type PendingMessage = {
  ref: string;
  content: string;
  // The id of the event this message answers, when it is a reply.
  replyTo?: string;
  status: 'sending' | 'failed';
};

export type SendResult = { ok: true } | { ok: false; error: string };

// The parts of the browser the store uses, so tests can pass fakes.
export type ChatEnvironment = {
  createSocket: (url: string) => WebSocket;
  url: string;
  randomId: () => string;
  setTimeout: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => void;
};

const FRIENDLY_ERRORS: Partial<Record<ErrorCode | 'offline', string>> = {
  not_member: 'Você não é membro desta comunidade.',
  rate_limited: 'Calma, muitas mensagens seguidas. Espere um pouco.',
  empty_content: 'Escreva uma mensagem antes de enviar.',
  content_too_long: 'A mensagem passou do limite de caracteres.',
  server_error: 'Algo deu errado. Tente de novo.',
  offline: 'Sem conexão com o chat. Tentando reconectar…'
};

function browserEnvironment(): ChatEnvironment {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';

  return {
    createSocket: (url) => new WebSocket(url),
    url: `${protocol}//${location.host}/ws`,
    randomId: () => crypto.randomUUID(),
    setTimeout: (callback, ms) => setTimeout(callback, ms),
    clearTimeout: (timer) => clearTimeout(timer)
  };
}

// Sorted by arrival order (seq); id breaks a tie that should never happen.
function compareEvents(a: ChatEvent, b: ChatEvent): number {
  return a.seq - b.seq || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// The chat state of one community page. The client never decides the author and never
// trusts its own checks: they only warn the person sooner. The server decides.
export class ChatStore {
  status = $state<ChatStatus>('idle');
  events = $state<ChatEvent[]>([]);
  pending = $state<PendingMessage[]>([]);
  error = $state<string | null>(null);
  attempts = $state(0);
  // How many times the history finished loading: above 1, the connection dropped and came back.
  historyLoads = $state(0);

  readonly communityId: string;
  readonly userId: string;

  #env: ChatEnvironment | null;
  #socket: WebSocket | null = null;
  #intentionalClose = false;
  #reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(communityId: string, userId: string, env?: ChatEnvironment) {
    this.communityId = communityId;
    this.userId = userId;
    this.#env = env ?? null;
  }

  get #environment(): ChatEnvironment {
    this.#env ??= browserEnvironment();
    return this.#env;
  }

  connectChat(): void {
    const env = this.#environment;

    this.#intentionalClose = false;
    this.status = 'connecting';

    // The session cookie goes along by itself.
    const socket = env.createSocket(env.url);
    this.#socket = socket;

    socket.addEventListener('open', () => {
      if (this.#socket !== socket) return;
      this.status = 'loading_history';
      socket.send(JSON.stringify({ type: 'join', communityId: this.communityId }));
    });

    socket.addEventListener('message', (message: MessageEvent) => {
      if (this.#socket !== socket) return;
      if (typeof message.data === 'string') this.onServerMessage(message.data);
    });

    // A refused upgrade (no session, for example) also ends here: the browser does not say why.
    socket.addEventListener('close', (event: CloseEvent) => {
      if (this.#socket !== socket) return;
      this.#socket = null;
      this.scheduleReconnect(event.code);
    });
  }

  onServerMessage(text: string): void {
    let message: ServerMessage;

    try {
      message = JSON.parse(text) as ServerMessage;
    } catch {
      console.warn('[chat] ignored a message that is not JSON');
      return;
    }

    switch (message.type) {
      case 'event': {
        const event = message.event;
        this.addEvent(event);

        if (event.authorId === this.userId) {
          const index = this.pending.findIndex(
            (item) =>
              event.kind === 1 && item.status === 'sending' && item.content === event.content
          );
          if (index !== -1) this.pending.splice(index, 1);
        }
        break;
      }

      case 'history_end':
        this.historyLoads += 1;
        this.status = 'live';
        this.attempts = 0;
        this.error = null;
        break;

      case 'error':
        if (message.ref) {
          const item = this.pending.find((pending) => pending.ref === message.ref);
          if (item) item.status = 'failed';
        }

        // Removed from the community (or it was removed): this chat is over.
        if (message.code === 'not_member' && !message.ref) {
          this.disconnectChat();
        }

        this.showError(message.code, message.message);
        break;
    }
  }

  addEvent(event: ChatEvent): void {
    // Repeated after a reconnect: already shown.
    if (this.events.some((existing) => existing.id === event.id)) return;

    const last = this.events.at(-1);

    if (!last || compareEvents(last, event) < 0) {
      this.events.push(event);
      return;
    }

    this.events = [...this.events, event].sort(compareEvents);
  }

  sendChatMessage(text: string, replyTo?: string): SendResult {
    const draft = validateEventShape({
      kind: 1,
      tags: [[COMMUNITY_TAG, this.communityId], ...(replyTo ? [[REPLY_TAG, replyTo]] : [])],
      content: text.trim()
    });

    if (!draft.ok) {
      this.showError(draft.error);
      return { ok: false, error: this.error ?? 'Mensagem inválida.' };
    }

    if (this.status !== 'live' || !this.#socket) {
      this.showError('offline');
      return { ok: false, error: this.error ?? 'Sem conexão com o chat.' };
    }

    const ref = this.#environment.randomId();
    this.pending.push({ ref, content: draft.value.content, replyTo, status: 'sending' });
    this.#socket.send(JSON.stringify({ type: 'event', event: draft.value, ref }));
    this.error = null;

    return { ok: true };
  }

  // Sends a failed message again.
  retry(ref: string): SendResult {
    const index = this.pending.findIndex((item) => item.ref === ref);
    if (index === -1) return { ok: false, error: 'Mensagem não encontrada.' };

    const [item] = this.pending.splice(index, 1);
    return this.sendChatMessage(item.content, item.replyTo);
  }

  scheduleReconnect(code: number): void {
    this.status = 'offline';

    // Left on purpose, or the server ended the session: no reconnect.
    if (this.#intentionalClose || code === CLOSE_CODES.SESSION_ENDED) {
      if (code === CLOSE_CODES.SESSION_ENDED) {
        this.error = 'Sua sessão terminou. Entre novamente para usar o chat.';
      }
      return;
    }

    // Messages still "sending" may never arrive: let the person try again.
    for (const item of this.pending) item.status = 'failed';

    const env = this.#environment;
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** this.attempts, RECONNECT_MAX_MS);
    this.attempts += 1;

    if (this.#reconnectTimer) env.clearTimeout(this.#reconnectTimer);
    this.#reconnectTimer = env.setTimeout(() => {
      this.#reconnectTimer = null;
      this.connectChat();
    }, delay);
  }

  disconnectChat(): void {
    this.#intentionalClose = true;

    if (this.#reconnectTimer && this.#env) this.#env.clearTimeout(this.#reconnectTimer);
    this.#reconnectTimer = null;

    const socket = this.#socket;
    this.#socket = null;
    socket?.close(1000, 'left');

    this.status = 'offline';
  }

  showError(code: ErrorCode | 'offline', serverText?: string): void {
    this.error = FRIENDLY_ERRORS[code] ?? serverText ?? 'Não foi possível concluir a ação.';
  }
}
