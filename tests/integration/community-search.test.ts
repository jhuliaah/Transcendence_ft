import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getPrisma } from '../../src/lib/server/db';
import { searchPublicCommunities } from '../../src/lib/server/services/community-listing';
import { readCommunitySearch } from '../../src/lib/schemas/community-search';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

// Every name carries the marker, so communities of other tests never enter the results.
const marker = `busca-${randomUUID().slice(0, 8)}`;
const names = Array.from({ length: 12 }, (_, i) => `${marker} ${String(i + 1).padStart(2, '0')}`);
const hidden = [`${marker} private`, `${marker} removed`];
const concurrentNames = Array.from(
  { length: 10 },
  (_, i) => `${marker} concorrente ${String(i + 1).padStart(2, '0')}`
);
const emails = [`${marker}-a@example.com`, `${marker}-b@example.com`];
let viewer = '';

const search = (query: string, viewerId: string | null = null) =>
  searchPublicCommunities(viewerId, readCommunitySearch(new URLSearchParams(query)));
const namesOf = async (query: string, viewerId: string | null = null) =>
  (await search(query, viewerId)).communities.map((community) => community.name);

beforeAll(async () => {
  const [a, b] = await Promise.all(emails.map((email, i) => createTestUser(email, `P${i}`)));
  viewer = a.id;

  const created = [];
  for (const name of names) {
    created.push(await createTestCommunity({ name, visibility: 'PUBLIC' }));
  }
  await createTestCommunity({ name: hidden[0], visibility: 'PRIVATE' });
  const removed = await createTestCommunity({ name: hidden[1], visibility: 'PUBLIC' });
  await getPrisma().community.update({
    where: { id: removed.id },
    data: { deletedAt: new Date() }
  });
  await getPrisma().community.update({
    where: { id: created[4].id },
    data: { joinPolicy: 'APPROVAL', description: `${marker}-descricao` }
  });

  // 07 has two members, 03 has one plus a pending request, which does not count.
  for (const [userId, community, status] of [
    [a.id, created[6], 'ACTIVE'],
    [b.id, created[6], 'ACTIVE'],
    [b.id, created[2], 'ACTIVE'],
    [a.id, created[2], 'PENDING']
  ] as const) {
    await createTestMembership({ userId, communityId: community.id, status });
  }
});

afterAll(async () => {
  await cleanupTestData({ communityNames: [...names, ...hidden, ...concurrentNames] });
  await cleanupTestData({ userEmails: emails });
});

describe('searchPublicCommunities', () => {
  it('pages the results, without private or removed ones', async () => {
    const first = await search(`q=${marker}&sort=name`);
    const second = await search(`q=${marker}&sort=name&page=2`);

    expect(first).toMatchObject({ total: 12, page: 1, pageCount: 2 });
    expect(first.communities.map((c) => c.name)).toEqual(names.slice(0, 10));
    expect(second.communities.map((c) => c.name)).toEqual(names.slice(10));
    expect((await search(`q=${marker}&page=99`)).page).toBe(2);
  });

  it('orders by active members, across pages and without repeating', async () => {
    const first = await namesOf(`q=${marker}&sort=members`);
    const second = await namesOf(`q=${marker}&sort=members&page=2`);

    expect(first.slice(0, 2)).toEqual([names[6], names[2]]);
    expect(new Set([...first, ...second]).size).toBe(12);
  });

  it('searches the description and filters by entry and participation', async () => {
    expect(await namesOf(`q=${marker}-DESCRICAO`)).toEqual([names[4]]);
    expect(await namesOf(`q=${marker}&entry=approval`)).toEqual([names[4]]);
    expect(await namesOf(`q=${marker}&mine=member`, viewer)).toEqual([names[6]]);
    expect((await search(`q=${marker}&mine=other`, viewer)).total).toBe(11);
    // A visitor has no participation to filter by.
    expect((await search(`q=${marker}&mine=member`)).total).toBe(12);
  });

  it('keeps each paginated result internally consistent during concurrent inserts', async () => {
    const searches = Array.from({ length: 20 }, () => search(`q=${marker}&sort=name`));

    const insertions = Promise.all(
      concurrentNames.map((name) => createTestCommunity({ name, visibility: 'PUBLIC' }))
    );

    const [results] = await Promise.all([Promise.all(searches), insertions]);

    for (const result of results) {
      expect(result.page).toBe(1);
      expect(result.pageCount).toBe(Math.max(1, Math.ceil(result.total / 10)));
      expect(result.communities).toHaveLength(Math.min(10, result.total));
      expect(new Set(result.communities.map((community) => community.id)).size).toBe(
        result.communities.length
      );
      expect(result.communities.every((community) => community.name.includes(marker))).toBe(true);
    }
  });
});
