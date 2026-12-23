// Load test: many people in the same community, chatting, voting and opening the page at the
// same time. It only uses the routes a browser uses. Run it with `make load-test`.
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

const BASE = process.env.LOAD_BASE_URL ?? 'https://localhost:8443';
const USERS = Number(process.env.LOAD_USERS ?? 50);
const MESSAGES_PER_USER = 4; // below the rate limit of 10 messages in 10 seconds
const PAGE_LOADS = 200;
const TIMEOUT_MS = 60_000;

// The certificate of the local stack is self-signed. Never skipped for another host.
const local = new URL(BASE).hostname === 'localhost';
if (local) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};

const percentile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] ?? 0);
};
const timing = (values) =>
  `median ${percentile(values, 0.5)} ms, p95 ${percentile(values, 0.95)} ms`;

async function until(done, what) {
  const limit = Date.now() + TIMEOUT_MS;
  while (!done()) {
    if (Date.now() > limit) return check(false, `timed out waiting for ${what}`);
    await sleep(50);
  }
}

async function inBatches(items, size, run) {
  const results = [];
  for (let i = 0; i < items.length; i += size) {
    results.push(...(await Promise.all(items.slice(i, i + size).map(run))));
  }
  return results;
}

function request(path, user, init = {}) {
  return fetch(`${BASE}${path}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...init,
    headers: { ...init.headers, ...(user?.cookie && { cookie: user.cookie }) }
  });
}

// A form action, answered as JSON: { type: 'success' | 'failure' | 'redirect', ... }.
async function action(path, user, fields = {}) {
  const response = await request(path, user, {
    method: 'POST',
    headers: { origin: BASE, accept: 'application/json', 'x-sveltekit-action': 'true' },
    body: new URLSearchParams(fields)
  });
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('session='))
    ?.split(';')[0];

  return { ...(await response.json()), cookie };
}

function expectType(result, type, what) {
  if (result.type !== type) throw new Error(`${what} failed: ${JSON.stringify(result)}`);
  return result;
}

async function signUp(index, run) {
  const fields = {
    email: `load-${run}-${index}@example.test`,
    password: `load-${run}`,
    name: `Load ${index}`
  };
  expectType(await action('/cadastro', null, fields), 'success', 'sign up');
  const { cookie } = expectType(await action('/login', null, fields), 'redirect', 'log in');

  return { cookie, events: [] };
}

function connect(user, communityId) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws`, {
      headers: { cookie: user.cookie, origin: BASE },
      rejectUnauthorized: !local
    });
    user.socket = socket;
    user.errors = [];
    socket.on('error', reject);
    socket.on('open', () => socket.send(JSON.stringify({ type: 'join', communityId })));
    socket.on('message', (data) => {
      const message = JSON.parse(data.toString());
      if (message.type === 'history_end') resolve();
      if (message.type === 'error') user.errors.push(message.code);
      if (message.type === 'event') {
        user.events.push({ ...message.event, receivedAt: performance.now() });
      }
    });
  });
}

// Reads the data of a page. SvelteKit sends each node as a list where objects point to
// positions of the same list.
async function pageData(path, user) {
  const response = await request(`${path}/__data.json`, user);
  const { nodes } = await response.json();

  const decode = (list, index) => {
    if (index < 0) return undefined;
    const value = list[index];
    if (Array.isArray(value)) {
      return typeof value[0] === 'string' ? value[1] : value.map((i) => decode(list, i));
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, i]) => [k, decode(list, i)]));
    }
    return value;
  };

  return Object.assign({}, ...nodes.filter((n) => n?.data).map((n) => decode(n.data, 0)));
}

async function main() {
  const run = randomUUID().slice(0, 8);
  const started = performance.now();

  const users = await inBatches([...Array(USERS).keys()], 5, (i) => signUp(i, run));
  const [owner, ...others] = users;

  const created = await action('/communities/new', owner, {
    name: `Load ${run}`,
    visibility: 'PUBLIC',
    joinPolicy: 'OPEN'
  });
  const community = expectType(created, 'redirect', 'create community').location;
  const communityId = community.split('/').pop();

  const joins = await Promise.all(others.map((user) => action(`${community}?/join`, user)));
  check(
    joins.every((r) => r.type === 'success'),
    `${others.length} people join at the same time`
  );
  console.log(`setup of ${USERS} users: ${Math.round((performance.now() - started) / 1000)} s`);

  // Chat: everybody is connected and writes at once.
  await Promise.all(users.map((user) => connect(user, communityId)));
  const total = USERS * MESSAGES_PER_USER;
  const sentAt = new Map();
  const messages = (user) => user.events.filter((event) => event.kind === 1);

  for (let round = 0; round < MESSAGES_PER_USER; round += 1) {
    users.forEach((user, i) => {
      const content = `message ${round} of ${i}`;
      sentAt.set(content, performance.now());
      const event = { kind: 1, tags: [['h', communityId]], content };
      user.socket.send(JSON.stringify({ type: 'event', event }));
    });
    await sleep(500);
  }
  await until(() => users.every((u) => messages(u).length >= total), 'every message');
  await sleep(500); // a duplicate would arrive after the last expected one

  check(
    users.every((u) => messages(u).length === total) &&
      users.every((u) => new Set(messages(u).map((e) => e.id)).size === total),
    `${total} messages reach the ${USERS} connections once each`
  );
  const order = messages(owner)
    .map((e) => e.id)
    .join();
  check(
    users.every(
      (u) =>
        messages(u)
          .map((e) => e.id)
          .join() === order
    ),
    'every connection receives them in the same order'
  );
  check(
    users.every((u) => u.errors.length === 0),
    'no message is refused'
  );
  const delivery = users.flatMap((u) =>
    messages(u).map((e) => e.receivedAt - sentAt.get(e.content))
  );

  // Voting: a proposal that everybody but two people vote on at the same time.
  const newProject = await action(`${community}/projects/new`, owner, {
    title: 'Projeto do teste de carga',
    description: 'Proposta votada por muitas pessoas ao mesmo tempo.'
  });
  const project = expectType(newProject, 'redirect', 'create project').location.replace(
    /\/edit$/,
    ''
  );
  const task = { title: 'Tarefa', description: 'Única.', stack: 'Node', capacity: '1' };
  expectType(
    await action(`${project}/tasks?/add`, owner, { ...task, percent: '100' }),
    'success',
    'add task'
  );
  expectType(await action(`${project}/submit`, owner), 'redirect', 'submit');
  const proposal = async () => (await pageData(community, owner)).proposals[0];
  const { proposalId } = await proposal();

  // Half Yes and half No, two votes short of everybody: the voting must stay open.
  const early = users.slice(0, USERS - 2);
  const voteTimes = [];
  const vote = async (user, choice) => {
    const before = performance.now();
    const fields = { proposalId, choice };
    if (choice === 'no') Object.assign(fields, { objection: 'change', comment: 'Carga.' });
    const result = await action(`${community}?/vote`, user, fields);
    voteTimes.push(performance.now() - before);
    return result.type;
  };
  const answers = await Promise.all(early.map((user, i) => vote(user, i % 2 ? 'no' : 'yes')));
  const half = early.length / 2;
  let view = await proposal();

  check(
    answers.every((type) => type === 'success'),
    `${early.length} simultaneous votes are accepted`
  );
  check(
    view.yes === half && view.no === half && view.status === 'OPEN',
    `the saved count is ${half} Yes and ${half} No, still open`
  );

  const repeated = await Promise.all(early.map((user) => vote(user, 'yes')));
  view = await proposal();
  check(
    repeated.every((type) => type === 'failure') && view.yes + view.no === early.length,
    'a second vote of each person is refused'
  );

  await Promise.all(users.slice(USERS - 2).map((user) => vote(user, 'yes')));
  view = await proposal();
  check(
    view.status === 'APPROVED' && view.yes === half + 2,
    'the last two votes close the voting as approved'
  );
  const results = (user) => user.events.filter((event) => event.kind === 4112).length;
  await until(() => users.every((u) => results(u) > 0), 'the result');
  check(
    users.every((u) => results(u) === 1),
    'every connection receives the result once'
  );

  // Pages: many loads of the community at once.
  const pageTimes = [];
  const statuses = await inBatches([...Array(PAGE_LOADS).keys()], USERS, async (i) => {
    const before = performance.now();
    const response = await request(community, users[i % USERS]);
    await response.text();
    pageTimes.push(performance.now() - before);
    return response.status;
  });
  check(
    statuses.every((status) => status === 200),
    `${PAGE_LOADS} page loads, ${USERS} at a time, answer 200`
  );

  console.log(`\nMachine: ${os.cpus()[0].model}, ${os.cpus().length} CPUs`);
  console.log(`Message delivery (${delivery.length}): ${timing(delivery)}`);
  console.log(`Vote answer (${voteTimes.length}): ${timing(voteTimes)}`);
  console.log(`Page load (${pageTimes.length}): ${timing(pageTimes)}`);

  users.forEach((user) => user.socket.close());
}

await main().catch((error) => check(false, error.stack ?? String(error)));
process.exit(failures.length ? 1 : 0);
