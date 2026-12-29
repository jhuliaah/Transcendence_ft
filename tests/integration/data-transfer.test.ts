import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { parseImport } from '../../src/lib/data/import';
import { getPrisma } from '../../src/lib/server/db';
import { exportUserData, toDatasetCsv } from '../../src/lib/server/services/data-export';
import { importProjects } from '../../src/lib/server/services/data-import';
import { leaveCommunity } from '../../src/lib/server/services/community-leave';
import { removeCommunityMember } from '../../src/lib/server/services/community-member-removal';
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

  await createTestMembership({
    userId: ana,
    communityId: community,
    role: 'OWNER',
    status: 'ACTIVE'
  });

  await createTestMembership({
    userId: beto,
    communityId: community,
    role: 'OWNER',
    status: 'ACTIVE'
  });
});

afterAll(async () => {
  // CommunityEvent é append-only: os eventos não podem ser apagados.
  await getPrisma().project.deleteMany({
    where: { authorId: { in: [ana, beto] } }
  });

  await cleanupTestData({ communityNames: names });
  await cleanupTestData({ userEmails: emails });
});

describe('import and export', () => {
  it('imports drafts, records an event and notifies other active members', async () => {
    const prisma = getPrisma();

    const previousEventCount = await prisma.communityEvent.count({
      where: { communityId: community, type: 'PROJECTS_IMPORTED' }
    });

    const previousAnaNotifications = await prisma.notification.count({
      where: { userId: ana, type: 'PROJECTS_IMPORTED' }
    });

    const previousBetoNotifications = await prisma.notification.count({
      where: { userId: beto, type: 'PROJECTS_IMPORTED' }
    });

    await expect(importProjects(ana, community, projects)).resolves.toEqual({
      ok: true,
      projects: 1,
      tasks: 2
    });

    const events = await prisma.communityEvent.findMany({
      where: { communityId: community, type: 'PROJECTS_IMPORTED' },
      orderBy: { createdAt: 'desc' },
      take: 1
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: ana,
      entityType: 'PROJECT',
      payload: {
        projectCount: 1,
        taskCount: 2
      }
    });

    expect(
      await prisma.communityEvent.count({
        where: { communityId: community, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousEventCount + 1);

    expect(
      await prisma.notification.count({
        where: { userId: ana, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousAnaNotifications);

    expect(
      await prisma.notification.count({
        where: { userId: beto, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousBetoNotifications + 1);

    const notification = await prisma.notification.findFirst({
      where: {
        userId: beto,
        type: 'PROJECTS_IMPORTED',
        eventKey: `community-event:${events[0].id}`
      }
    });

    expect(notification).toMatchObject({
      title: 'Projetos importados',
      resourceType: 'community',
      resourceId: community
    });

    expect(notification?.message).toContain('1 projeto');

    const data = await exportUserData(ana);

    expect(data.projects).toMatchObject([{ ...projects[0], status: 'DRAFT' }]);

    expect(parseImport(toDatasetCsv(data, 'projects'), 'csv')).toEqual({
      ok: true,
      projects
    });

    expect(parseImport(JSON.stringify(data), 'json')).toEqual({
      ok: true,
      projects
    });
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

    expect(await getPrisma().communityEvent.count({ where: { communityId: other } })).toBe(0);
  });

  it('preserves both imports when two imports run concurrently', async () => {
    const prisma = getPrisma();

    const previousProjects = await prisma.project.count({
      where: { communityId: community, title: projects[0].title }
    });

    const previousTasks = await prisma.projectTask.count({
      where: {
        project: {
          communityId: community,
          title: projects[0].title
        }
      }
    });

    const previousEvents = await prisma.communityEvent.count({
      where: { communityId: community, type: 'PROJECTS_IMPORTED' }
    });

    const previousAnaNotifications = await prisma.notification.count({
      where: { userId: ana, type: 'PROJECTS_IMPORTED' }
    });

    const previousBetoNotifications = await prisma.notification.count({
      where: { userId: beto, type: 'PROJECTS_IMPORTED' }
    });

    const results = await Promise.all([
      importProjects(ana, community, projects),
      importProjects(beto, community, projects)
    ]);

    expect(results).toEqual([
      { ok: true, projects: 1, tasks: 2 },
      { ok: true, projects: 1, tasks: 2 }
    ]);

    expect(
      await prisma.project.count({
        where: { communityId: community, title: projects[0].title }
      })
    ).toBe(previousProjects + 2);

    expect(
      await prisma.projectTask.count({
        where: {
          project: {
            communityId: community,
            title: projects[0].title
          }
        }
      })
    ).toBe(previousTasks + 4);

    expect(
      await prisma.communityEvent.count({
        where: { communityId: community, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousEvents + 2);

    expect(
      await prisma.notification.count({
        where: { userId: ana, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousAnaNotifications + 1);

    expect(
      await prisma.notification.count({
        where: { userId: beto, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousBetoNotifications + 1);
  });

  it('serializes an import concurrent with the member leaving', async () => {
    const prisma = getPrisma();

    const previousProjects = await prisma.project.count({
      where: { communityId: community, authorId: beto, title: projects[0].title }
    });

    const previousEvents = await prisma.communityEvent.count({
      where: { communityId: community, type: 'PROJECTS_IMPORTED' }
    });

    const [importResult, leaveResult] = await Promise.all([
      importProjects(beto, community, projects),
      leaveCommunity(community, beto)
    ]);

    expect(leaveResult).toEqual({ success: true });

    expect(importResult).toMatchObject(
      importResult.ok ? { ok: true, projects: 1, tasks: 2 } : { ok: false, error: 'not_member' }
    );

    const membership = await prisma.communityMembership.findUniqueOrThrow({
      where: {
        userId_communityId: {
          userId: beto,
          communityId: community
        }
      }
    });

    expect(membership.status).toBe('LEFT');

    expect(
      await prisma.project.count({
        where: { communityId: community, authorId: beto, title: projects[0].title }
      })
    ).toBe(previousProjects + (importResult.ok ? 1 : 0));

    expect(
      await prisma.communityEvent.count({
        where: { communityId: community, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousEvents + (importResult.ok ? 1 : 0));
  });

  it('serializes an import concurrent with member removal', async () => {
    const prisma = getPrisma();

    await prisma.communityMembership.update({
      where: {
        userId_communityId: {
          userId: beto,
          communityId: community
        }
      },
      data: {
        status: 'ACTIVE',
        role: 'MEMBER',
        joinedAt: new Date()
      }
    });

    const previousProjects = await prisma.project.count({
      where: { communityId: community, authorId: beto, title: projects[0].title }
    });

    const previousEvents = await prisma.communityEvent.count({
      where: { communityId: community, type: 'PROJECTS_IMPORTED' }
    });

    const [importResult, removalResult] = await Promise.all([
      importProjects(beto, community, projects),
      removeCommunityMember({
        communityId: community,
        actorId: ana,
        targetUserId: beto
      })
    ]);

    expect(removalResult).toEqual({ success: true });

    expect(importResult).toMatchObject(
      importResult.ok ? { ok: true, projects: 1, tasks: 2 } : { ok: false, error: 'not_member' }
    );

    const membership = await prisma.communityMembership.findUniqueOrThrow({
      where: {
        userId_communityId: {
          userId: beto,
          communityId: community
        }
      }
    });

    expect(membership.status).toBe('REMOVED');

    expect(
      await prisma.project.count({
        where: { communityId: community, authorId: beto, title: projects[0].title }
      })
    ).toBe(previousProjects + (importResult.ok ? 1 : 0));

    expect(
      await prisma.communityEvent.count({
        where: { communityId: community, type: 'PROJECTS_IMPORTED' }
      })
    ).toBe(previousEvents + (importResult.ok ? 1 : 0));

    expect(
      await prisma.notification.count({
        where: {
          userId: beto,
          type: 'COMMUNITY_MEMBER_REMOVED_SELF'
        }
      })
    ).toBeGreaterThan(0);
  });
});
