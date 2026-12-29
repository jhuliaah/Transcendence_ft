// @vitest-environment node

import { afterAll, beforeEach, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { createCommunity } from '../../src/lib/server/services/community';
import {
  EVENT_LOG_PAGE_SIZE,
  exportCommunityEventLog,
  listCommunityEventLog
} from '../../src/lib/server/services/community-event-log';

import { createTestUser } from './helpers/users';
import { createTestMembership } from './helpers/communities';
import { cleanupTestData } from './helpers/cleanup';

const prisma = getPrisma();

const emails = [
  'event-log-owner@example.com',
  'event-log-member@example.com',
  'event-log-outsider@example.com'
];
const names = ['Event Log Integration Test'];

async function cleanup() {
  await cleanupTestData({ userEmails: emails, communityNames: names });
}

beforeEach(cleanup);

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

async function createFixture(messages: number) {
  const owner = await createTestUser('event-log-owner@example.com', 'Dona do Log');
  const member = await createTestUser('event-log-member@example.com', 'Membro do Log');
  const outsider = await createTestUser('event-log-outsider@example.com', 'Fora do Log');

  const created = await createCommunity(
    { name: names[0], visibility: 'PRIVATE', joinPolicy: 'APPROVAL' },
    owner.id
  );
  if (!created.success) throw new Error('setup failed');
  const communityId = created.community.id;

  await createTestMembership({ userId: member.id, communityId, role: 'MEMBER', status: 'ACTIVE' });

  for (let index = 1; index <= messages; index += 1) {
    await prisma.event.create({
      data: {
        communityId,
        authorId: index % 2 ? member.id : owner.id,
        kind: 1,
        tags: [['h', communityId]],
        content: `Mensagem ${index}`
      }
    });
  }

  await prisma.communityEvent.create({
    data: {
      communityId,
      actorId: owner.id,
      type: 'COMMUNITY_TESTED',
      entityType: 'COMMUNITY',
      entityId: communityId
    }
  });

  return { owner, member, outsider, communityId };
}

it('lists the events of the community to any active member, newest first', async () => {
  const { member, communityId } = await createFixture(3);

  const log = await listCommunityEventLog(communityId, member.id, 1);

  expect(log).toMatchObject({
    community: { id: communityId, name: names[0] },
    total: 4,
    page: 1,
    pageCount: 1
  });
  expect(log?.events.map((event) => [event.kindLabel, event.summary, event.authorName])).toEqual([
    ['Mensagem', 'Mensagem 3', 'Membro do Log'],
    ['Mensagem', 'Mensagem 2', 'Dona do Log'],
    ['Mensagem', 'Mensagem 1', 'Membro do Log'],
    ['Regras', 'Regras da comunidade registradas.', 'Arenium']
  ]);
});

it('splits the events into pages and keeps the page inside the range', async () => {
  const { owner, communityId } = await createFixture(EVENT_LOG_PAGE_SIZE + 4);

  const second = await listCommunityEventLog(communityId, owner.id, 2);
  const beyond = await listCommunityEventLog(communityId, owner.id, 99);
  const invalid = await listCommunityEventLog(communityId, owner.id, Number.NaN);

  expect(second?.pageCount).toBe(2);
  expect(second?.events.map((event) => event.summary)).toEqual([
    'Mensagem 4',
    'Mensagem 3',
    'Mensagem 2',
    'Mensagem 1',
    'Regras da comunidade registradas.'
  ]);
  expect(beyond?.page).toBe(2);
  expect(invalid?.page).toBe(1);
  expect(invalid?.events).toHaveLength(EVENT_LOG_PAGE_SIZE);
});

it('exports every event oldest first, with the community history', async () => {
  const { member, communityId } = await createFixture(2);

  const data = await exportCommunityEventLog(communityId, member.id);

  expect(data?.community).toEqual({ id: communityId, name: names[0] });
  expect(data?.events.map((event) => [event.type, event.content])).toEqual([
    ['Regras', expect.objectContaining({ quorumPercent: 50 })],
    ['Mensagem', 'Mensagem 1'],
    ['Mensagem', 'Mensagem 2']
  ]);
  expect(data?.history).toEqual([
    expect.objectContaining({ type: 'COMMUNITY_TESTED', entityId: communityId })
  ]);
});

it('hides the events from people who are not active members', async () => {
  const { member, outsider, communityId } = await createFixture(1);
  await prisma.communityMembership.update({
    where: { userId_communityId: { userId: member.id, communityId } },
    data: { status: 'LEFT' }
  });

  expect(await listCommunityEventLog(communityId, outsider.id, 1)).toBeNull();
  expect(await listCommunityEventLog(communityId, member.id, 1)).toBeNull();
  expect(await exportCommunityEventLog(communityId, outsider.id)).toBeNull();
});

it('hides the events of a removed community', async () => {
  const { owner, communityId } = await createFixture(1);
  await prisma.community.update({ where: { id: communityId }, data: { deletedAt: new Date() } });

  expect(await listCommunityEventLog(communityId, owner.id, 1)).toBeNull();
});
