// Load test: concurrent communities, advanced search, chat, voting,
// friendships, data transfer and presence.
// It only uses the routes and WebSocket protocol used by the browser.
// Run it with `make load-test`.
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

const BASE = process.env.LOAD_BASE_URL ?? 'https://localhost:8443';
const USERS = Number(process.env.LOAD_USERS ?? 50);
const MESSAGES_PER_USER = 4;
const PAGE_LOADS = 200;
const FRIENDSHIP_QUERY_LOADS = 100;
const SEARCH_LOADS = Number(process.env.LOAD_SEARCH_REQUESTS ?? 200);
const SEARCH_CONCURRENCY = Math.min(Number(process.env.LOAD_SEARCH_CONCURRENCY ?? 50), USERS);
const SEARCH_COMMUNITIES = 25;
const DATA_IMPORTERS = Math.min(10, USERS);
const PROJECTS_PER_IMPORT = 5;
const TIMEOUT_MS = 60_000;

if (!Number.isInteger(USERS) || USERS < 3) {
  throw new Error('LOAD_USERS must be an integer greater than or equal to 3');
}

if (!Number.isInteger(SEARCH_LOADS) || SEARCH_LOADS < 1) {
  throw new Error('LOAD_SEARCH_REQUESTS must be a positive integer');
}

if (!Number.isInteger(SEARCH_CONCURRENCY) || SEARCH_CONCURRENCY < 1) {
  throw new Error('LOAD_SEARCH_CONCURRENCY must be a positive integer');
}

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
    if (Date.now() > limit) {
      return check(false, `timed out waiting for ${what}`);
    }

    await sleep(50);
  }
}

async function inBatches(items, size, run) {
  const results = [];

  for (let i = 0; i < items.length; i += size) {
    const batch = items.slice(i, i + size);

    results.push(...(await Promise.all(batch.map((item, offset) => run(item, i + offset)))));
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

async function uploadImport(user, communityId, filename, contents) {
  const form = new FormData();
  form.append('communityId', communityId);
  form.append('file', new Blob([contents], { type: 'application/octet-stream' }), filename);

  const response = await request('/perfil/dados?/import', user, {
    method: 'POST',
    headers: {
      origin: BASE,
      accept: 'application/json',
      'x-sveltekit-action': 'true'
    },
    body: form
  });

  const result = await response.json();

  return {
    ...result,
    httpStatus: response.status
  };
}

function expectType(result, type, what) {
  if (result.type !== type) {
    throw new Error(`${what} failed: ${JSON.stringify(result)}`);
  }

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

  return { cookie, events: [], presenceSnapshots: [], presenceEvents: [], errors: [] };
}

function attachSocketMessages(user, socket) {
  socket.on('message', (data) => {
    const message = JSON.parse(data.toString());

    if (message.type === 'error') user.errors.push(message.code);

    if (message.type === 'event') {
      user.events.push({ ...message.event, receivedAt: performance.now() });
    }

    if (message.type === 'presence_snapshot') {
      user.presenceSnapshots.push({
        online: message.online,
        receivedAt: performance.now()
      });
    }

    if (message.type === 'presence') {
      user.presenceEvents.push({
        userId: message.userId,
        online: message.online,
        receivedAt: performance.now()
      });
    }
  });
}

function connect(user, communityId) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws`, {
      headers: { cookie: user.cookie, origin: BASE },
      rejectUnauthorized: !local
    });

    user.socket = socket;
    socket.on('error', reject);
    attachSocketMessages(user, socket);

    socket.on('open', () => socket.send(JSON.stringify({ type: 'join', communityId })));
    socket.on('message', (data) => {
      const message = JSON.parse(data.toString());
      if (message.type === 'history_end') resolve();
    });
  });
}

// Reads the data of a page. SvelteKit sends each node as a list where objects point to
// positions of the same list.
async function pageData(path, user) {
  const url = new URL(path, BASE);
  const response = await request(`${url.pathname}/__data.json${url.search}`, user);

  if (!response.ok) {
    throw new Error(`Page ${path} returned HTTP ${response.status}`);
  }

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

  return Object.assign(
    {},
    ...nodes.filter((node) => node?.data).map((node) => decode(node.data, 0))
  );
}

async function createSearchCommunity(owner, marker, index) {
  const number = String(index + 1).padStart(2, '0');
  const joinPolicy = index % 2 === 0 ? 'OPEN' : 'APPROVAL';

  const result = expectType(
    await action('/communities/new', owner, {
      name: `${marker} Community ${number}`,
      description: `${marker}-description-${number}`,
      visibility: 'PUBLIC',
      joinPolicy
    }),
    'redirect',
    `create search community ${number}`
  );

  const communityPath = result.location;
  const communityId = communityPath.split('/').filter(Boolean).at(-1);

  if (!communityId) {
    throw new Error(`Could not obtain community ID from ${communityPath}`);
  }

  return { id: communityId, name: `${marker} Community ${number}`, joinPolicy };
}

async function testCommunitySearch(users, run) {
  console.log('\n===== ADVANCED COMMUNITY SEARCH LOAD TEST =====');

  const started = performance.now();
  const [owner, member] = users;
  const marker = `SEARCH-${run}`;

  const communities = await inBatches([...Array(SEARCH_COMMUNITIES).keys()], 5, (index) =>
    createSearchCommunity(owner, marker, index)
  );

  check(
    communities.length === SEARCH_COMMUNITIES &&
      new Set(communities.map((community) => community.id)).size === SEARCH_COMMUNITIES,
    `${SEARCH_COMMUNITIES} distinct public communities created for search tests`
  );

  const memberCommunities = communities
    .filter((community) => community.joinPolicy === 'OPEN')
    .slice(0, 5);

  const joins = await Promise.all(
    memberCommunities.map((community) => action(`/communities/${community.id}?/join`, member))
  );

  check(
    joins.every((result) => result.type === 'success'),
    'search test member joins five OPEN communities'
  );

  const readSearch = async (params = '') => pageData(`/communities${params}`, member);

  const base = await readSearch(`?q=${encodeURIComponent(marker)}&sort=name`);

  check(
    base.total === SEARCH_COMMUNITIES && base.pageCount === 3 && base.communities.length === 10,
    'search by name and description returns all 25 matching communities with 10 per page'
  );

  const pages = await Promise.all(
    [1, 2, 3].map((page) => readSearch(`?q=${encodeURIComponent(marker)}&sort=name&page=${page}`))
  );

  const allPages = pages.flatMap((page) => page.communities ?? []);
  const allIds = allPages.map((community) => community.id);
  const expectedNames = [...communities]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((community) => community.name);

  check(
    allPages.length === SEARCH_COMMUNITIES && new Set(allIds).size === SEARCH_COMMUNITIES,
    'pagination returns all matching communities without repeated IDs'
  );

  check(
    allPages.map((community) => community.name).join('|') === expectedNames.join('|'),
    'name sorting is stable across all pages'
  );

  const lastPage = await readSearch(`?q=${encodeURIComponent(marker)}&sort=name&page=99`);

  check(
    lastPage.page === 3 && lastPage.pageCount === 3 && lastPage.communities.length === 5,
    'page beyond the last result is clamped to the final page'
  );

  const open = await readSearch(`?q=${encodeURIComponent(marker)}&entry=open`);
  const approval = await readSearch(`?q=${encodeURIComponent(marker)}&entry=approval`);

  check(
    open.total === 13 &&
      open.communities.every((community) => {
        const source = communities.find((item) => item.id === community.id);
        return source?.joinPolicy === 'OPEN';
      }),
    'OPEN filter returns exactly 13 matching communities'
  );

  check(
    approval.total === 12 &&
      approval.communities.every((community) => {
        const source = communities.find((item) => item.id === community.id);
        return source?.joinPolicy === 'APPROVAL';
      }),
    'APPROVAL filter returns exactly 12 matching communities'
  );

  const mine = await readSearch(`?q=${encodeURIComponent(marker)}&mine=member`);
  const other = await readSearch(`?q=${encodeURIComponent(marker)}&mine=other`);

  check(
    mine.total === 5 &&
      mine.communities.every((community) => community.participation?.status === 'MEMBER'),
    'member filter returns exactly the five communities joined by the viewer'
  );

  check(
    other.total === 20 &&
      other.communities.every((community) => community.participation?.status !== 'MEMBER'),
    'other filter excludes the five communities joined by the viewer'
  );

  const descriptionQuery = `${marker}-description-07`;
  const descriptionSearch = await readSearch(`?q=${encodeURIComponent(descriptionQuery)}`);

  check(
    descriptionSearch.total === 1 && descriptionSearch.communities[0]?.id === communities[6]?.id,
    'description search finds the exact matching community'
  );

  const members = await readSearch(`?q=${encodeURIComponent(marker)}&sort=members`);

  const memberCounts = (members.communities ?? []).map((community) => community.memberCount);

  check(
    memberCounts.length === 10 &&
      memberCounts.every((count, index) => index === 0 || memberCounts[index - 1] >= count),
    'member sorting returns communities in descending member-count order'
  );

  const allMemberPages = await Promise.all(
    [1, 2, 3].map((page) =>
      readSearch(`?q=${encodeURIComponent(marker)}&sort=members&page=${page}`)
    )
  );

  const sortedByMembers = allMemberPages.flatMap((page) => page.communities ?? []);

  check(
    sortedByMembers.length === SEARCH_COMMUNITIES &&
      sortedByMembers.slice(0, 5).every((community) => community.memberCount === 2) &&
      sortedByMembers.slice(5).every((community) => community.memberCount === 1),
    'member sorting and pagination preserve the expected counts across all pages'
  );

  const recent = await readSearch(`?q=${encodeURIComponent(marker)}&sort=recent`);

  check(
    recent.total === SEARCH_COMMUNITIES && recent.communities.length === 10,
    'recent sorting returns the first page with the expected page size'
  );

  // Concurrent requests exercise the real public listing route with different
  // combinations of query, filters, sorting and pagination.
  const searchTimes = [];
  const concurrentCases = [
    `?q=${encodeURIComponent(marker)}&sort=recent`,
    `?q=${encodeURIComponent(marker)}&sort=name&page=2`,
    `?q=${encodeURIComponent(marker)}&sort=members&page=3`,
    `?q=${encodeURIComponent(marker)}&entry=open`,
    `?q=${encodeURIComponent(marker)}&entry=approval`,
    `?q=${encodeURIComponent(marker)}&mine=member`,
    `?q=${encodeURIComponent(marker)}&mine=other`,
    `?q=${encodeURIComponent(descriptionQuery)}`
  ];

  const concurrentResults = await inBatches(
    [...Array(SEARCH_LOADS).keys()],
    SEARCH_CONCURRENCY,
    async (index) => {
      const query = concurrentCases[index % concurrentCases.length];

      // Participation filters must use the user who joined the five test communities.
      // Other users correctly have zero joined communities in this isolated dataset.
      const isParticipationQuery = query.includes('mine=member') || query.includes('mine=other');

      const user = isParticipationQuery ? member : users[index % users.length];

      const before = performance.now();
      const data = await pageData(`/communities${query}`, user);
      searchTimes.push(performance.now() - before);

      return { query, data, userIndex: users.indexOf(user) };
    }
  );

  const concurrentFailures = concurrentResults.flatMap(({ query, data, userIndex }, index) => {
    let valid = Array.isArray(data.communities);

    if (valid) {
      if (query.includes('entry=open')) {
        valid = data.total === 13;
      } else if (query.includes('entry=approval')) {
        valid = data.total === 12;
      } else if (query.includes('mine=member')) {
        valid = data.total === 5;
      } else if (query.includes('mine=other')) {
        valid = data.total === 20;
      } else if (query.includes('description-07')) {
        valid = data.total === 1;
      } else if (query.includes('page=2')) {
        valid = data.page === 2;
      } else if (query.includes('page=3')) {
        valid = data.page === 3;
      } else {
        valid = data.total === SEARCH_COMMUNITIES;
      }
    }

    return valid
      ? []
      : [
          `request ${index}: user=${userIndex}, query=${query}, total=${data.total}, page=${data.page}, pageCount=${data.pageCount}, communities=${Array.isArray(data.communities) ? data.communities.length : 'invalid'}`
        ];
  });

  check(
    concurrentFailures.length === 0,
    `${SEARCH_LOADS} concurrent search requests return consistent results`
  );

  if (concurrentFailures.length > 0) {
    console.error(
      `Concurrent search failures (${concurrentFailures.length}):\n${concurrentFailures
        .slice(0, 10)
        .join('\n')}`
    );
  }

  console.log(
    `Search dataset and assertions: ${Math.round((performance.now() - started) / 1000)} s`
  );
  console.log(
    `Concurrent search requests (${searchTimes.length}, concurrency ${SEARCH_CONCURRENCY}): ${timing(searchTimes)}`
  );
}

async function testFriendships(users) {
  console.log('\n===== FRIENDSHIP LOAD TEST =====');

  const started = performance.now();

  const profiles = await inBatches(users, 10, (user) => pageData('/perfil', user));
  const userIds = profiles.map((profile) => profile.user?.id);

  check(
    userIds.every((id) => typeof id === 'string' && id.length > 0) &&
      new Set(userIds).size === users.length,
    `${users.length} authenticated profiles expose distinct user IDs`
  );

  if (userIds.some((id) => typeof id !== 'string' || id.length === 0)) {
    throw new Error('Could not obtain all user IDs from authenticated profiles');
  }

  const [owner, ...requesters] = users;
  const ownerId = userIds[0];
  const requesterIds = userIds.slice(1);

  const requestTimes = [];

  const requestResults = await Promise.all(
    requesters.map(async (user) => {
      const before = performance.now();
      const result = await action(`/perfil/${ownerId}?/request`, user);
      requestTimes.push(performance.now() - before);
      return result;
    })
  );

  check(
    requestResults.every((result) => result.type === 'success'),
    `${requesters.length} simultaneous friendship requests are accepted`
  );

  const receivedProfile = await pageData('/perfil', owner);
  const receivedNotifications = await pageData('/notificacoes', owner);

  const friendRequests = receivedProfile.friendRequests ?? [];
  const requestNotifications = (receivedNotifications.notifications ?? []).filter(
    (notification) => notification.type === 'FRIEND_REQUEST'
  );

  check(
    friendRequests.length === requesters.length,
    `target profile lists all ${requesters.length} received requests`
  );

  check(
    requestNotifications.length === requesters.length,
    `target receives exactly ${requesters.length} FRIEND_REQUEST notifications`
  );

  check(
    friendRequests.every((friend) => requesterIds.includes(friend.id)),
    'received requests belong to the expected users'
  );

  const acceptTimes = [];

  const acceptResults = await Promise.all(
    requesterIds.map(async (requesterId) => {
      const before = performance.now();
      const result = await action('/perfil?/acceptFriend', owner, { userId: requesterId });
      acceptTimes.push(performance.now() - before);
      return result;
    })
  );

  check(
    acceptResults.every((result) => result.type === 'success'),
    `${requesters.length} simultaneous friendship acceptances succeed`
  );

  const finalOwnerProfile = await pageData('/perfil', owner);

  check(
    (finalOwnerProfile.friends ?? []).length === requesters.length,
    `target profile lists all ${requesters.length} accepted friends`
  );

  check(
    (finalOwnerProfile.friendRequests ?? []).length === 0,
    'target has no remaining received requests'
  );

  check(
    (finalOwnerProfile.friends ?? []).every((friend) => requesterIds.includes(friend.id)),
    'accepted friendships belong to the expected users'
  );

  const friendshipQueryTimes = [];

  const friendshipQueries = await inBatches(
    [...Array(FRIENDSHIP_QUERY_LOADS).keys()],
    50,
    async (index) => {
      const userIndex = index % users.length;
      const user = users[userIndex];
      const expectedFriendId = userIndex === 0 ? null : ownerId;
      const before = performance.now();

      const data =
        index < users.length
          ? await pageData('/perfil', user)
          : await pageData('/notificacoes', user);

      friendshipQueryTimes.push(performance.now() - before);

      if (index < users.length) {
        const friends = data.friends ?? [];

        return (
          (userIndex === 0 && friends.length === requesterIds.length) ||
          (userIndex !== 0 && friends.length === 1 && friends[0].id === expectedFriendId)
        );
      }

      const notifications = data.notifications ?? [];

      if (userIndex === 0) {
        return (
          notifications.filter((notification) => notification.type === 'FRIEND_REQUEST').length ===
          requesterIds.length
        );
      }

      return (
        notifications.filter((notification) => notification.type === 'FRIEND_ACCEPTED').length === 1
      );
    }
  );

  check(
    friendshipQueries.every(Boolean),
    `${FRIENDSHIP_QUERY_LOADS} concurrent profile/notification queries return consistent data`
  );

  const acceptedNotificationChecks = await inBatches(requesters, 10, async (user) => {
    const data = await pageData('/notificacoes', user);

    return (
      (data.notifications ?? []).filter((notification) => notification.type === 'FRIEND_ACCEPTED')
        .length === 1
    );
  });

  check(
    acceptedNotificationChecks.every(Boolean),
    `all ${requesters.length} requesters receive exactly one FRIEND_ACCEPTED notification`
  );

  console.log(
    `Friendship setup and operations: ${Math.round((performance.now() - started) / 1000)} s`
  );
  console.log(`Friend request (${requestTimes.length}): ${timing(requestTimes)}`);
  console.log(`Friend acceptance (${acceptTimes.length}): ${timing(acceptTimes)}`);
  console.log(
    `Friendship page queries (${friendshipQueryTimes.length}): ${timing(friendshipQueryTimes)}`
  );

  return { userIds, ownerId };
}

function csvCell(value) {
  const text = String(value);
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function makeImportFile(format, marker, count) {
  const projects = Array.from({ length: count }, (_, index) => ({
    title: `${marker}-project-${index}`,
    description: `Load test description ${index}`,
    communityShare: 0,
    tasks: [
      {
        title: `${marker}-task-${index}`,
        description: 'Load test task',
        stack: 'Node',
        capacity: 1,
        percent: 100
      }
    ]
  }));

  if (format === 'json') {
    return {
      filename: `${marker}.json`,
      contents: JSON.stringify({ projects })
    };
  }

  if (format === 'csv') {
    const header = [
      'projectTitle',
      'projectDescription',
      'communityShare',
      'taskTitle',
      'taskDescription',
      'stack',
      'capacity',
      'percent'
    ];

    const rows = projects.map((project) => [
      project.title,
      project.description,
      project.communityShare,
      project.tasks[0].title,
      project.tasks[0].description,
      project.tasks[0].stack,
      project.tasks[0].capacity,
      project.tasks[0].percent
    ]);

    return {
      filename: `${marker}.csv`,
      contents: [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
    };
  }

  const xmlProjects = projects
    .map(
      (project) => `
    <project>
      <title>${project.title}</title>
      <description>${project.description}</description>
      <communityShare>${project.communityShare}</communityShare>
      <tasks>
        <task>
          <title>${project.tasks[0].title}</title>
          <description>${project.tasks[0].description}</description>
          <stack>${project.tasks[0].stack}</stack>
          <capacity>${project.tasks[0].capacity}</capacity>
          <percent>${project.tasks[0].percent}</percent>
        </task>
      </tasks>
    </project>`
    )
    .join('');

  return {
    filename: `${marker}.xml`,
    contents: `<?xml version="1.0" encoding="UTF-8"?><arenium><projects>${xmlProjects}</projects></arenium>`
  };
}

async function exportJson(user) {
  const response = await request('/perfil/dados/exportar?format=json', user);

  if (!response.ok) {
    throw new Error(`JSON export returned HTTP ${response.status}`);
  }

  return response.json();
}

async function testDataTransfer(users, communityId, run) {
  console.log('\n===== DATA IMPORT / EXPORT LOAD TEST =====');

  const started = performance.now();
  const importTimes = [];
  const importers = users.slice(0, DATA_IMPORTERS);
  const formats = ['json', 'csv', 'xml'];

  const importResults = await Promise.all(
    importers.map(async (user, index) => {
      const format = formats[index % formats.length];
      const marker = `LOAD-${run}-${index}`;
      const file = makeImportFile(format, marker, PROJECTS_PER_IMPORT);
      const before = performance.now();

      const result = await uploadImport(user, communityId, file.filename, file.contents);
      importTimes.push(performance.now() - before);

      return { result, marker, format };
    })
  );

  check(
    importResults.every(({ result }) => result.type === 'success' && result.httpStatus === 200),
    `${DATA_IMPORTERS} simultaneous imports across JSON, CSV and XML succeed`
  );

  // Invalid input contains one valid project followed by one invalid project.
  // The entire import must be rejected without creating the valid first project.
  const invalidImportChecks = await Promise.all(
    importers.map(async (user, index) => {
      const marker = `LOAD-${run}-${index}-INVALID`;
      const invalid = JSON.stringify({
        projects: [
          {
            title: `${marker}-valid`,
            description: 'This must not be imported',
            communityShare: 0,
            tasks: []
          },
          {
            title: '',
            description: '',
            communityShare: 'invalid',
            tasks: []
          }
        ]
      });

      const result = await uploadImport(user, communityId, `${marker}.json`, invalid);

      return result.type === 'failure' && result.httpStatus === 400;
    })
  );

  check(
    invalidImportChecks.every(Boolean),
    'invalid imports return HTTP 400 and are rejected before writing any project'
  );

  const jsonExportTimes = [];

  const exports = await inBatches(users, 10, async (user, index) => {
    const before = performance.now();
    const data = await exportJson(user);
    jsonExportTimes.push(performance.now() - before);

    return { data, index };
  });

  const isolationChecks = exports.map(({ data, index }) => {
    const ownMarker = index < DATA_IMPORTERS ? `LOAD-${run}-${index}` : null;
    const projects = data.projects ?? [];

    if (!ownMarker) {
      return !projects.some((project) => project.title?.startsWith(`LOAD-${run}-`));
    }

    const ownProjects = projects.filter((project) => project.title?.startsWith(ownMarker));
    const foreignProjects = projects.filter(
      (project) =>
        project.title?.startsWith(`LOAD-${run}-`) && !project.title?.startsWith(ownMarker)
    );

    const ownTasks = ownProjects.reduce(
      (total, project) => total + (project.tasks?.length ?? 0),
      0
    );

    return (
      ownProjects.length === PROJECTS_PER_IMPORT &&
      ownTasks === PROJECTS_PER_IMPORT &&
      foreignProjects.length === 0
    );
  });

  check(
    isolationChecks.every(Boolean),
    `each importer exports exactly ${PROJECTS_PER_IMPORT} own projects and ${PROJECTS_PER_IMPORT} tasks, with no foreign projects`
  );

  // A failed import must not leave the valid project that preceded the invalid one.
  const atomicityChecks = exports.slice(0, DATA_IMPORTERS).map(({ data }, index) => {
    const marker = `LOAD-${run}-${index}-INVALID`;
    return !(data.projects ?? []).some((project) => project.title?.startsWith(marker));
  });

  check(atomicityChecks.every(Boolean), 'failed imports leave no partially created projects');

  // Check the other export formats for every importer.
  const alternateExportTimes = [];

  const alternateExports = await inBatches(importers, 5, async (user, index) => {
    const marker = `LOAD-${run}-${index}`;

    const beforeXml = performance.now();
    const xmlResponse = await request('/perfil/dados/exportar?format=xml', user);
    const xml = await xmlResponse.text();
    alternateExportTimes.push(performance.now() - beforeXml);

    const beforeCsv = performance.now();
    const csvResponse = await request('/perfil/dados/exportar?format=csv&data=projects', user);
    const csv = await csvResponse.text();
    alternateExportTimes.push(performance.now() - beforeCsv);

    return (
      xmlResponse.ok &&
      csvResponse.ok &&
      xml.includes(`${marker}-project-0`) &&
      csv.includes(`${marker}-project-0`) &&
      xmlResponse.headers.get('content-type')?.includes('application/xml') &&
      csvResponse.headers.get('content-type')?.includes('text/csv')
    );
  });

  check(
    alternateExports.every(Boolean),
    'XML and CSV exports contain the authenticated user’s imported projects'
  );

  console.log(`Data transfer operations: ${Math.round((performance.now() - started) / 1000)} s`);
  console.log(`Concurrent imports (${importTimes.length}): ${timing(importTimes)}`);
  console.log(`JSON exports (${jsonExportTimes.length}): ${timing(jsonExportTimes)}`);
  console.log(`XML/CSV exports (${alternateExportTimes.length}): ${timing(alternateExportTimes)}`);
}

async function testPresence(users, userIds, ownerId) {
  console.log('\n===== PRESENCE LOAD TEST =====');

  const started = performance.now();
  const [owner, ...requesters] = users;
  const requesterIds = userIds.slice(1);

  // Every connected user subscribes to their friends' presence.
  users.forEach((user) => {
    user.presenceSnapshots = [];
    user.presenceEvents = [];
    user.socket.send(JSON.stringify({ type: 'presence' }));
  });

  await until(
    () => users.every((user) => user.presenceSnapshots.length >= 1),
    'presence snapshots for all connected users'
  );

  const ownerSnapshot = owner.presenceSnapshots.at(-1)?.online ?? [];

  check(
    requesterIds.every((id) => ownerSnapshot.includes(id)),
    'the owner presence snapshot contains all online friends'
  );

  const requesterSnapshotChecks = requesters.map((user) => {
    const online = user.presenceSnapshots.at(-1)?.online ?? [];

    // Each requester is friends with the owner, but not with the other requesters.
    return online.includes(ownerId) && online.every((id) => id === ownerId);
  });

  check(
    requesterSnapshotChecks.every(Boolean),
    'each requester sees the owner but never sees unrelated users'
  );

  // The owner has only one connection. Closing it should announce offline to all friends.
  owner.socket.close();

  await until(
    () =>
      requesters.every((user) =>
        user.presenceEvents.some((event) => event.userId === ownerId && event.online === false)
      ),
    'offline presence updates for all friends'
  );

  const offlineChecks = requesters.map(
    (user) =>
      user.presenceEvents.filter((event) => event.userId === ownerId && event.online === false)
        .length === 1
  );

  check(
    offlineChecks.every(Boolean),
    'all friends receive exactly one offline update when the last connection closes'
  );

  const leakedPresence = requesters.some((user) =>
    user.presenceEvents.some((event) => event.userId !== ownerId)
  );

  check(!leakedPresence, 'presence updates do not expose unrelated user IDs');

  const snapshotTimes = users
    .map((user) => user.presenceSnapshots[0]?.receivedAt - started)
    .filter(Number.isFinite);

  const offlineTimes = requesters.flatMap((user) =>
    user.presenceEvents
      .filter((event) => event.userId === ownerId && !event.online)
      .map((event) => event.receivedAt - started)
  );

  console.log(`Presence snapshots (${snapshotTimes.length}): ${timing(snapshotTimes)}`);
  console.log(`Offline updates (${offlineTimes.length}): ${timing(offlineTimes)}`);
}

async function main() {
  const run = randomUUID().slice(0, 8);
  const started = performance.now();

  const users = await inBatches([...Array(USERS).keys()], 5, (i) => signUp(i, run));
  const [owner, ...others] = users;

  const created = await action('/communities/new', owner, {
    name: `Load ${run}`,
    description: `Load test community ${run}`,
    visibility: 'PUBLIC',
    joinPolicy: 'OPEN'
  });

  const community = expectType(created, 'redirect', 'create community').location;
  const communityId = community.split('/').filter(Boolean).at(-1);

  if (!communityId) {
    throw new Error(`Could not obtain community ID from ${community}`);
  }

  const joins = await Promise.all(others.map((user) => action(`${community}?/join`, user)));

  check(
    joins.every((result) => result.type === 'success'),
    `${others.length} people join at the same time`
  );

  console.log(`setup of ${USERS} users: ${Math.round((performance.now() - started) / 1000)} s`);

  // Advanced search uses its own isolated dataset.
  await testCommunitySearch(users, run);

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

  await until(() => users.every((user) => messages(user).length >= total), 'every message');
  await sleep(500);

  check(
    users.every((user) => messages(user).length === total) &&
      users.every((user) => new Set(messages(user).map((event) => event.id)).size === total),
    `${total} messages reach the ${USERS} connections once each`
  );

  const order = messages(owner)
    .map((event) => event.id)
    .join();

  check(
    users.every(
      (user) =>
        messages(user)
          .map((event) => event.id)
          .join() === order
    ),
    'every connection receives them in the same order'
  );

  check(
    users.every((user) => user.errors.length === 0),
    'no message is refused'
  );

  const delivery = users.flatMap((user) =>
    messages(user).map((event) => event.receivedAt - sentAt.get(event.content))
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

  const early = users.slice(0, USERS - 2);
  const voteTimes = [];

  const vote = async (user, choice) => {
    const before = performance.now();
    const fields = { proposalId, choice };

    if (choice === 'no') {
      Object.assign(fields, { objection: 'change', comment: 'Carga.' });
    }

    const result = await action(`${community}?/vote`, user, fields);
    voteTimes.push(performance.now() - before);

    return result.type;
  };

  const answers = await Promise.all(
    early.map((user, index) => vote(user, index % 2 ? 'no' : 'yes'))
  );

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

  await until(() => users.every((user) => results(user) > 0), 'the result');

  check(
    users.every((user) => results(user) === 1),
    'every connection receives the result once'
  );

  // Friendship requests, acceptances, and notification queries.
  const { userIds, ownerId } = await testFriendships(users);

  // Import/export tests use the same authenticated users and community.
  await testDataTransfer(users, communityId, run);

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

  // Presence is tested last because the owner connection is intentionally closed.
  await testPresence(users, userIds, ownerId);

  console.log(`\nMachine: ${os.cpus()[0].model}, ${os.cpus().length} CPUs`);
  console.log(`Message delivery (${delivery.length}): ${timing(delivery)}`);
  console.log(`Vote answer (${voteTimes.length}): ${timing(voteTimes)}`);
  console.log(`Page load (${pageTimes.length}): ${timing(pageTimes)}`);

  users.forEach((user) => {
    if (user.socket?.readyState === WebSocket.OPEN) user.socket.close();
  });
}

await main().catch((error) => check(false, error.stack ?? String(error)));

process.exit(failures.length ? 1 : 0);
