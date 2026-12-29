// @vitest-environment node

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import { RATE_LIMIT } from '../../src/lib/chat/limits';
import type { ServerMessage } from '../../src/lib/chat/types';
import { attachChatServer } from '../../src/lib/server/chat/attach';
import {
  disconnectCommunity,
  disconnectSession,
  disconnectUser
} from '../../src/lib/server/chat/disconnect';
import { chatState } from '../../src/lib/server/chat/state';
import { getPrisma } from '../../src/lib/server/db';
import { createSession, hashSessionToken } from '../../src/lib/server/services/auth';

import { cleanupTestData } from './helpers/cleanup';
import { createTestCommunity, createTestMembership } from './helpers/communities';
import { createTestUser } from './helpers/users';

const prisma = getPrisma();

const ORIGIN = 'http://chat.test';

const emails = {
  alice: 'chat-alice@example.com',
  bob: 'chat-bob@example.com',
  outsider: 'chat-outsider@example.com'
};

const communityNames = ['Chat Integration Test', 'Chat Integration Other'];

let server: Server;
let stopChat: () => void;
let url: string;

type Fixture = Awaited<ReturnType<typeof createFixture>>;
let fixture: Fixture;

async function createFixture() {
  const [alice, bob, outsider] = await Promise.all([
    createTestUser(emails.alice, 'Alice'),
    createTestUser(emails.bob, 'Bob'),
    createTestUser(emails.outsider, 'Outsider')
  ]);

  const community = await createTestCommunity({ name: communityNames[0] });
  const other = await createTestCommunity({ name: communityNames[1] });

  await Promise.all([
    createTestMembership({ userId: alice.id, communityId: community.id, status: 'ACTIVE' }),
    createTestMembership({ userId: bob.id, communityId: community.id, status: 'ACTIVE' }),
    createTestMembership({ userId: alice.id, communityId: other.id, status: 'ACTIVE' })
  ]);

  const [aliceSession, bobSession, outsiderSession] = await Promise.all([
    createSession(alice.id),
    createSession(bob.id),
    createSession(outsider.id)
  ]);

  return {
    alice,
    bob,
    outsider,
    community,
    other,
    tokens: {
      alice: aliceSession.token,
      bob: bobSession.token,
      outsider: outsiderSession.token
    }
  };
}

// A test client that records every message, so a test can wait for one.
class Client {
  readonly messages: ServerMessage[] = [];
  readonly socket: WebSocket;
  closeCode: number | null = null;

  private waiters: (() => void)[] = [];

  constructor(socket: WebSocket) {
    this.socket = socket;

    socket.on('message', (data) => {
      this.messages.push(JSON.parse(String(data)) as ServerMessage);
      this.notify();
    });

    socket.on('close', (code) => {
      this.closeCode = code;
      this.notify();
    });
  }

  private notify() {
    for (const waiter of this.waiters.splice(0)) waiter();
  }

  send(message: unknown) {
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  async waitFor<T extends ServerMessage>(
    predicate: (message: ServerMessage) => message is T,
    from = 0
  ): Promise<T> {
    const deadline = Date.now() + 3000;

    for (;;) {
      const found = this.messages.slice(from).find(predicate);
      if (found) return found;
      if (Date.now() > deadline) throw new Error(`timed out; got ${JSON.stringify(this.messages)}`);

      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 100);
      });
    }
  }

  async waitForClose(): Promise<number> {
    const deadline = Date.now() + 3000;

    while (this.closeCode === null) {
      if (Date.now() > deadline) throw new Error('connection did not close');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    return this.closeCode;
  }

  async join(communityId: string) {
    const from = this.messages.length;
    this.send({ type: 'join', communityId });

    return this.waitFor(
      (message): message is Extract<ServerMessage, { type: 'history_end' | 'error' }> =>
        message.type === 'history_end' || message.type === 'error',
      from
    );
  }
}

const clients: Client[] = [];

function connect(token: string | null, origin = ORIGIN): Promise<Client> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, {
      headers: { Origin: origin, ...(token && { Cookie: `session=${token}` }) }
    });

    socket.once('open', () => {
      const client = new Client(socket);
      clients.push(client);
      resolve(client);
    });

    socket.once('unexpected-response', (_request, response) => {
      reject(new Error(`HTTP ${response.statusCode}`));
    });

    socket.once('error', reject);
  });
}

const isError = (message: ServerMessage): message is Extract<ServerMessage, { type: 'error' }> =>
  message.type === 'error';

const isEvent = (message: ServerMessage): message is Extract<ServerMessage, { type: 'event' }> =>
  message.type === 'event';

function draft(communityId: string, content: string, extraTags: string[][] = []) {
  return { kind: 1, tags: [['h', communityId], ...extraTags], content };
}

beforeAll(async () => {
  server = createServer((_request, response) => {
    response.statusCode = 404;
    response.end();
  });

  stopChat = attachChatServer(server, { allowedOrigins: [ORIGIN] });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
});

afterAll(async () => {
  stopChat();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await cleanupTestData({ userEmails: Object.values(emails), communityNames });
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Each test starts with a clean rhythm count.
  chatState().recentPublishes.clear();
  await cleanupTestData({ userEmails: Object.values(emails), communityNames });
  fixture = await createFixture();
});

afterEach(() => {
  for (const client of clients.splice(0)) client.socket.terminate();
});

describe('the door (upgrade)', () => {
  it('refuses a connection without a session cookie', async () => {
    await expect(connect(null)).rejects.toThrow('HTTP 401');
  });

  it('refuses an invalid session', async () => {
    await expect(connect('not-a-real-token')).rejects.toThrow('HTTP 401');
  });

  it('refuses another origin, even with a valid session', async () => {
    await expect(connect(fixture.tokens.alice, 'https://evil.example')).rejects.toThrow('HTTP 403');
  });

  it('accepts a logged-in user from the site origin', async () => {
    const client = await connect(fixture.tokens.alice);
    expect(client.socket.readyState).toBe(WebSocket.OPEN);
  });

  it('never turns another path into a chat connection', async () => {
    const other = new WebSocket(url.replace('/ws', '/not-chat'), { headers: { Origin: ORIGIN } });

    const outcome = await new Promise((resolve) => {
      other.once('open', () => resolve('open'));
      other.once('error', () => resolve('closed'));
    });

    expect(outcome).toBe('closed');
  });
});

describe('join', () => {
  it('sends the history oldest first, then history_end', async () => {
    for (const content of ['first', 'second', 'third']) {
      await prisma.event.create({
        data: {
          communityId: fixture.community.id,
          authorId: fixture.bob.id,
          kind: 1,
          tags: [['h', fixture.community.id]],
          content
        }
      });
    }

    const alice = await connect(fixture.tokens.alice);
    const end = await alice.join(fixture.community.id);

    expect(end).toEqual({ type: 'history_end', communityId: fixture.community.id });
    expect(alice.messages.filter(isEvent).map((message) => message.event.content)).toEqual([
      'first',
      'second',
      'third'
    ]);
  });

  it('refuses someone who is not a member', async () => {
    const outsider = await connect(fixture.tokens.outsider);
    const answer = await outsider.join(fixture.community.id);

    expect(answer).toMatchObject({ type: 'error', code: 'not_member' });
  });

  it('refuses a removed community', async () => {
    await prisma.community.update({
      where: { id: fixture.community.id },
      data: { deletedAt: new Date() }
    });

    const alice = await connect(fixture.tokens.alice);

    expect(await alice.join(fixture.community.id)).toMatchObject({ code: 'not_member' });
  });
});

describe('publish', () => {
  it('saves the event with the author of the connection and sends it to everyone in the room', async () => {
    const alice = await connect(fixture.tokens.alice);
    const bob = await connect(fixture.tokens.bob);
    await alice.join(fixture.community.id);
    await bob.join(fixture.community.id);

    alice.send({
      type: 'event',
      ref: 'r1',
      event: { ...draft(fixture.community.id, '  olá  '), authorId: fixture.bob.id }
    });

    const received = await bob.waitFor(isEvent);
    const echoed = await alice.waitFor(isEvent);

    expect(received.event).toMatchObject({
      authorId: fixture.alice.id,
      content: 'olá',
      kind: 1,
      tags: [['h', fixture.community.id]]
    });
    expect(echoed.event.id).toBe(received.event.id);

    const saved = await prisma.event.findUniqueOrThrow({ where: { id: received.event.id } });
    expect(saved.authorId).toBe(fixture.alice.id);
  });

  it('does not send to connections in another community', async () => {
    const alice = await connect(fixture.tokens.alice);
    const bob = await connect(fixture.tokens.bob);
    await alice.join(fixture.other.id);
    await bob.join(fixture.community.id);

    alice.send({ type: 'event', event: draft(fixture.other.id, 'only for other') });
    await alice.waitFor(isEvent);

    expect(bob.messages.filter(isEvent)).toEqual([]);
  });

  it('refuses a non-member and saves nothing', async () => {
    const outsider = await connect(fixture.tokens.outsider);

    outsider.send({ type: 'event', ref: 'r9', event: draft(fixture.community.id, 'hi') });

    expect(await outsider.waitFor(isError)).toMatchObject({ code: 'not_member', ref: 'r9' });
    expect(await prisma.event.count({ where: { communityId: fixture.community.id } })).toBe(0);
  });

  it('accepts a reply to an event of the same community only', async () => {
    const foreign = await prisma.event.create({
      data: {
        communityId: fixture.other.id,
        authorId: fixture.alice.id,
        kind: 1,
        tags: [['h', fixture.other.id]],
        content: 'elsewhere'
      }
    });
    const local = await prisma.event.create({
      data: {
        communityId: fixture.community.id,
        authorId: fixture.bob.id,
        kind: 1,
        tags: [['h', fixture.community.id]],
        content: 'here'
      }
    });

    const alice = await connect(fixture.tokens.alice);
    await alice.join(fixture.community.id);

    alice.send({
      type: 'event',
      ref: 'bad',
      event: draft(fixture.community.id, 're', [['e', foreign.id]])
    });
    expect(await alice.waitFor(isError)).toMatchObject({ code: 'bad_reply', ref: 'bad' });

    const before = alice.messages.length;
    alice.send({ type: 'event', event: draft(fixture.community.id, 're', [['e', local.id]]) });
    const reply = await alice.waitFor(isEvent, before);
    expect(reply.event.tags).toContainEqual(['e', local.id]);
  });

  it('limits the rhythm of one user', async () => {
    const alice = await connect(fixture.tokens.alice);

    for (let i = 0; i <= RATE_LIMIT.maxMessages; i++) {
      alice.send({ type: 'event', ref: `r${i}`, event: draft(fixture.community.id, `m${i}`) });
    }

    const limited = await alice.waitFor(
      (message): message is Extract<ServerMessage, { type: 'error' }> =>
        isError(message) && message.code === 'rate_limited'
    );

    expect(limited.ref).toBe(`r${RATE_LIMIT.maxMessages}`);

    // The allowed ones are still being saved: wait for them, so cleanup does not race them.
    const deadline = Date.now() + 3000;
    while (
      (await prisma.event.count({ where: { communityId: fixture.community.id } })) <
      RATE_LIMIT.maxMessages
    ) {
      if (Date.now() > deadline) throw new Error('messages were not saved');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  });
});

describe('robustness', () => {
  it('answers bad messages with errors and keeps the connection working', async () => {
    const alice = await connect(fixture.tokens.alice);

    alice.send('{not json');
    expect(await alice.waitFor(isError)).toMatchObject({ code: 'not_json' });

    alice.socket.send(Buffer.from('binary'), { binary: true });
    await alice.waitFor(
      (message): message is Extract<ServerMessage, { type: 'error' }> =>
        isError(message) && message.code === 'binary_not_allowed'
    );

    alice.send({ type: 'shout' });
    await alice.waitFor(
      (message): message is Extract<ServerMessage, { type: 'error' }> =>
        isError(message) && message.code === 'unknown_type'
    );

    expect(await alice.join(fixture.community.id)).toMatchObject({ type: 'history_end' });
  });

  it('closes a connection that sends a frame above the limit', async () => {
    const alice = await connect(fixture.tokens.alice);

    alice.send('x'.repeat(64 * 1024));

    // 1009: message too big, from the ws maxPayload.
    expect(await alice.waitForClose()).toBe(1009);
  });
});

describe('disconnect', () => {
  it('takes a member who left out of the community', async () => {
    const alice = await connect(fixture.tokens.alice);
    const bob = await connect(fixture.tokens.bob);
    await alice.join(fixture.community.id);
    await bob.join(fixture.community.id);

    disconnectUser(fixture.bob.id, fixture.community.id);
    expect(await bob.waitFor(isError)).toMatchObject({ code: 'not_member' });

    alice.send({ type: 'event', event: draft(fixture.community.id, 'after bob left') });
    await alice.waitFor(isEvent);

    expect(bob.messages.filter(isEvent)).toEqual([]);
  });

  it('closes only the connections of the session that logged out', async () => {
    const alice = await connect(fixture.tokens.alice);
    const bob = await connect(fixture.tokens.bob);

    disconnectSession(hashSessionToken(fixture.tokens.alice));

    expect(await alice.waitForClose()).toBe(4001);
    expect(bob.socket.readyState).toBe(WebSocket.OPEN);
  });

  it('empties a removed community', async () => {
    const alice = await connect(fixture.tokens.alice);
    await alice.join(fixture.community.id);

    disconnectCommunity(fixture.community.id);

    expect(await alice.waitFor(isError)).toMatchObject({ code: 'not_member' });
  });
});
