import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { parseImport } from '../../src/lib/data/import';
import { getPrisma } from '../../src/lib/server/db';
import { exportUserData, toDatasetCsv } from '../../src/lib/server/services/data-export';
import { importProjects } from '../../src/lib/server/services/data-import';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

const marker = `dados-${randomUUID().slice(0, 8)}`;
const emails = [`${marker}-ana@example.com`, `${marker}-beto@example.com`];
const names = [`${marker} comunidade`, `${marker} fechada`];
let ana = '';
let beto = '';
let community = '';
let other = '';

const projects = [
  {
    title: `${marker} horta`,
    description: 'Plantar; colher, "regar"',
    communityShare: 60,
    tasks: [
      { title: 'Cavar', description: 'D', stack: 'pá', capacity: 2, percent: 30 },
      { title: '=Regar', description: 'D', stack: 'água', capacity: 1, percent: 10 }
    ]
  }
];

beforeAll(async () => {
  const [a, b] = await Promise.all(emails.map((email, i) => createTestUser(email, `P${i}`)));
  [ana, beto] = [a.id, b.id];
  const [first, second] = await Promise.all(
    names.map((name) => createTestCommunity({ name, visibility: 'PUBLIC' }))
  );
  [community, other] = [first.id, second.id];
  await createTestMembership({ userId: ana, communityId: community, status: 'ACTIVE' });
  await createTestMembership({ userId: beto, communityId: community, status: 'ACTIVE' });
});

afterAll(async () => {
  await getPrisma().project.deleteMany({ where: { authorId: { in: [ana, beto] } } });
  await cleanupTestData({ communityNames: names });
  await cleanupTestData({ userEmails: emails });
});

describe('import and export', () => {
  it('imports drafts in bulk and exports them back as an importable file', async () => {
    await expect(importProjects(ana, community, projects)).resolves.toEqual({
      ok: true,
      projects: 1,
      tasks: 2
    });

    const data = await exportUserData(ana);
    expect(data.projects).toMatchObject([{ ...projects[0], status: 'DRAFT' }]);
    expect(parseImport(toDatasetCsv(data, 'projects'), 'csv')).toEqual({ ok: true, projects });
    expect(parseImport(JSON.stringify(data), 'json')).toEqual({ ok: true, projects });
  });

  it('never exports another member nor any secret', async () => {
    await importProjects(beto, community, [{ ...projects[0], title: `${marker} do beto` }]);

    const text = JSON.stringify(await exportUserData(ana));

    expect(text).not.toContain('do beto');
    expect(text).not.toContain(emails[1]);
    expect(text).not.toContain('passwordHash');
  });

  it('writes nothing where the person is not a member', async () => {
    await expect(importProjects(ana, other, projects)).resolves.toEqual({
      ok: false,
      error: 'not_member'
    });
    expect(await getPrisma().project.count({ where: { communityId: other } })).toBe(0);
  });
});
