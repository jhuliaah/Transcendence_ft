// @vitest-environment node

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parseProposalContent } from '../../src/lib/governance/events';
import { getPrisma } from '../../src/lib/server/db';
import { createProject, submitProject } from '../../src/lib/server/services/project';
import {
  addProjectTask,
  listProjectTasks,
  removeProjectTask,
  setProjectCommunityShare,
  updateProjectTask
} from '../../src/lib/server/services/project-task';
import { cleanupTestData } from './helpers/cleanup';
import { createTestUser } from './helpers/users';
import { createTestCommunity, createTestMembership } from './helpers/communities';

const prisma = getPrisma();

const testEmails = [
  'task-author@example.com',
  'task-owner@example.com',
  'task-member@example.com',
  'task-outsider@example.com'
];
const testCommunityNames = ['Project Task Community'];

let communityId: string;
let authorId: string;
let ownerId: string;
let memberId: string;
let outsiderId: string;
let projectId: string;

function task(percent: number, overrides: Record<string, string> = {}) {
  return {
    title: `Task ${percent}`,
    description: 'Task description',
    stack: 'Node, PostgreSQL',
    capacity: '2',
    percent: String(percent),
    ...overrides
  };
}

async function add(percent: number) {
  const result = await addProjectTask(projectId, authorId, task(percent));

  if (!result.success) {
    throw new Error(`Could not add task: ${result.reason}`);
  }

  return result.task;
}

beforeEach(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });

  const [author, owner, member, outsider] = await Promise.all(
    testEmails.map((email, index) =>
      createTestUser(email, ['Task Author', 'Task Owner', 'Task Member', 'Task Outsider'][index])
    )
  );

  authorId = author.id;
  ownerId = owner.id;
  memberId = member.id;
  outsiderId = outsider.id;

  const community = await createTestCommunity({ name: testCommunityNames[0] });
  communityId = community.id;

  await Promise.all([
    createTestMembership({ userId: ownerId, communityId, role: 'OWNER', status: 'ACTIVE' }),
    createTestMembership({ userId: authorId, communityId, role: 'MEMBER', status: 'ACTIVE' }),
    createTestMembership({ userId: memberId, communityId, role: 'MEMBER', status: 'ACTIVE' })
  ]);

  const created = await createProject(
    { title: 'Task project', description: 'Project description' },
    communityId,
    authorId
  );

  if (!created.success) {
    throw new Error(`Could not create test project: ${created.reason}`);
  }

  projectId = created.project.id;
});

afterAll(async () => {
  await cleanupTestData({ userEmails: testEmails, communityNames: testCommunityNames });
  await prisma.$disconnect();
});

describe('project tasks', () => {
  it('lets the author add, edit and remove tasks of a draft', async () => {
    const created = await add(40);

    expect(created).toMatchObject({
      projectId,
      title: 'Task 40',
      stack: 'Node, PostgreSQL',
      capacity: 2,
      percent: 40
    });

    const updated = await updateProjectTask(
      projectId,
      created.id,
      authorId,
      task(55, { title: 'Renamed', capacity: '5' })
    );

    expect(updated).toMatchObject({
      success: true,
      task: { id: created.id, title: 'Renamed', capacity: 5, percent: 55 }
    });

    expect(await removeProjectTask(projectId, created.id, authorId)).toEqual({ success: true });
    expect(await listProjectTasks(projectId)).toEqual([]);
  });

  it('lists the tasks in the order they were created', async () => {
    const first = await add(10);
    const second = await add(20);
    const third = await add(30);

    expect((await listProjectTasks(projectId)).map((item) => item.id)).toEqual([
      first.id,
      second.id,
      third.id
    ]);
  });

  it('refuses anyone who is not the author, even an owner', async () => {
    const created = await add(50);

    for (const userId of [ownerId, memberId, outsiderId]) {
      expect(await addProjectTask(projectId, userId, task(10))).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
      expect(await updateProjectTask(projectId, created.id, userId, task(10))).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
      expect(await removeProjectTask(projectId, created.id, userId)).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
    }

    expect(await listProjectTasks(projectId)).toHaveLength(1);
    expect((await listProjectTasks(projectId))[0].percent).toBe(50);
  });

  it('refuses invalid values and stores nothing', async () => {
    for (const bad of [
      task(0),
      task(101),
      task(10, { capacity: '0' }),
      task(10, { capacity: '2.5' }),
      task(10, { title: '  ' }),
      task(10, { stack: '' })
    ]) {
      expect(await addProjectTask(projectId, authorId, bad)).toEqual({
        success: false,
        reason: 'INVALID_INPUT'
      });
    }

    expect(await listProjectTasks(projectId)).toEqual([]);
  });

  it('refuses the 21st task', async () => {
    await prisma.projectTask.createMany({
      data: Array.from({ length: 20 }, (_, index) => ({
        projectId,
        title: `Task ${index}`,
        description: 'Task description',
        stack: 'Node',
        capacity: 1,
        percent: 5
      }))
    });

    expect(await addProjectTask(projectId, authorId, task(1))).toEqual({
      success: false,
      reason: 'TOO_MANY_TASKS'
    });
  });

  it('never touches a task of another project', async () => {
    const other = await createProject(
      { title: 'Other project', description: 'Other description' },
      communityId,
      authorId
    );
    if (!other.success) throw new Error('could not create the other project');

    const foreign = await prisma.projectTask.create({
      data: {
        projectId: other.project.id,
        title: 'Foreign',
        description: 'Foreign task',
        stack: 'Go',
        capacity: 1,
        percent: 100
      }
    });

    expect(await updateProjectTask(projectId, foreign.id, authorId, task(10))).toEqual({
      success: false,
      reason: 'TASK_NOT_FOUND'
    });
    expect(await removeProjectTask(projectId, foreign.id, authorId)).toEqual({
      success: false,
      reason: 'TASK_NOT_FOUND'
    });

    const stored = await prisma.projectTask.findUniqueOrThrow({ where: { id: foreign.id } });
    expect(stored).toMatchObject({ title: 'Foreign', percent: 100 });
  });

  it('refuses a project of another community than the one in the URL', async () => {
    expect(await addProjectTask(projectId, authorId, task(10), 'another-community')).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
  });

  it('refuses an author who left the community', async () => {
    await prisma.communityMembership.updateMany({
      where: { communityId, userId: authorId },
      data: { status: 'LEFT' }
    });

    expect(await addProjectTask(projectId, authorId, task(10))).toEqual({
      success: false,
      reason: 'NOT_ACTIVE_MEMBER'
    });
  });

  it('refuses a project of a deleted community', async () => {
    await prisma.community.update({ where: { id: communityId }, data: { deletedAt: new Date() } });

    expect(await addProjectTask(projectId, authorId, task(10))).toEqual({
      success: false,
      reason: 'PROJECT_NOT_FOUND'
    });
  });

  it('removes the tasks together with the project', async () => {
    await add(100);

    await prisma.project.delete({ where: { id: projectId } });

    expect(await prisma.projectTask.count({ where: { projectId } })).toBe(0);
  });

  it('is protected by the database too', async () => {
    const base = {
      projectId,
      title: 'Task',
      description: 'Task description',
      stack: 'Node'
    };

    await expect(
      prisma.projectTask.create({ data: { ...base, capacity: 0, percent: 10 } })
    ).rejects.toThrow();
    await expect(
      prisma.projectTask.create({ data: { ...base, capacity: 1, percent: 0 } })
    ).rejects.toThrow();
    await expect(
      prisma.projectTask.create({ data: { ...base, capacity: 1, percent: 101 } })
    ).rejects.toThrow();
  });
});

describe('community share', () => {
  const share = (communityShare: string) => ({ communityShare });

  it('is 0 until the author sets it, and the author can change it', async () => {
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).communityShare
    ).toBe(0);

    expect(await setProjectCommunityShare(projectId, authorId, share('15'), communityId)).toEqual({
      success: true,
      communityShare: 15
    });
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).communityShare
    ).toBe(15);
  });

  it('refuses invalid values and anyone who is not the author', async () => {
    for (const value of ['', '-1', '101', '1.5', 'abc']) {
      expect(await setProjectCommunityShare(projectId, authorId, share(value))).toEqual({
        success: false,
        reason: 'INVALID_INPUT'
      });
    }

    for (const userId of [ownerId, memberId]) {
      expect(await setProjectCommunityShare(projectId, userId, share('10'))).toEqual({
        success: false,
        reason: 'FORBIDDEN'
      });
    }

    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).communityShare
    ).toBe(0);
  });

  it('is protected by the database too', async () => {
    await expect(
      prisma.project.update({ where: { id: projectId }, data: { communityShare: 101 } })
    ).rejects.toThrow();
    await expect(
      prisma.project.update({ where: { id: projectId }, data: { communityShare: -1 } })
    ).rejects.toThrow();
  });

  it('counts in the 100% needed to submit', async () => {
    await add(85);
    expect(await submitProject(projectId, authorId)).toMatchObject({
      success: false,
      reason: 'INVALID_PROJECT'
    });

    await setProjectCommunityShare(projectId, authorId, share('15'));
    expect(await submitProject(projectId, authorId)).toMatchObject({
      success: true,
      project: { status: 'VOTING' }
    });
  });

  it('refuses tasks plus community above 100', async () => {
    await add(100);
    await setProjectCommunityShare(projectId, authorId, share('10'));

    expect(await submitProject(projectId, authorId)).toMatchObject({
      success: false,
      reason: 'INVALID_PROJECT'
    });
  });

  it('is copied with the tasks into the proposal, and frozen after the submission', async () => {
    await add(60);
    await add(25);
    await setProjectCommunityShare(projectId, authorId, share('15'));
    expect((await submitProject(projectId, authorId)).success).toBe(true);

    const proposal = await prisma.proposal.findUniqueOrThrow({
      where: { projectId },
      include: { event: true }
    });
    const content = parseProposalContent(proposal.event.content);

    expect(content.communityShare).toBe(15);
    expect(content.tasks.map((item) => item.share)).toEqual([60, 25]);
    expect(content.tasks[0]).toMatchObject({
      title: 'Task 60',
      description: 'Task description',
      stack: 'Node, PostgreSQL',
      capacity: 2
    });

    expect(await setProjectCommunityShare(projectId, authorId, share('0'))).toEqual({
      success: false,
      reason: 'NOT_DRAFT'
    });
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).communityShare
    ).toBe(15);
  });
});

describe('tasks after the submission', () => {
  async function submitReady() {
    await add(60);
    await add(40);

    const result = await submitProject(projectId, authorId);
    expect(result.success).toBe(true);
  }

  it('lets the author submit once the percentages add up to 100', async () => {
    await add(70);
    expect(await submitProject(projectId, authorId)).toMatchObject({
      success: false,
      reason: 'INVALID_PROJECT'
    });

    await add(30);
    expect(await submitProject(projectId, authorId)).toMatchObject({
      success: true,
      project: { status: 'VOTING' }
    });
  });

  it('freezes the tasks: no add, edit or removal', async () => {
    await submitReady();
    const [first] = await listProjectTasks(projectId);

    expect(await addProjectTask(projectId, authorId, task(10))).toEqual({
      success: false,
      reason: 'NOT_DRAFT'
    });
    expect(await updateProjectTask(projectId, first.id, authorId, task(10))).toEqual({
      success: false,
      reason: 'NOT_DRAFT'
    });
    expect(await removeProjectTask(projectId, first.id, authorId)).toEqual({
      success: false,
      reason: 'NOT_DRAFT'
    });

    const stored = await listProjectTasks(projectId);
    expect(stored.map((item) => item.percent)).toEqual([60, 40]);
  });

  it('never submits a distribution that was changing at the same moment', async () => {
    // Two tasks add up to 100. While the author submits, other requests of the author
    // try to add a third one. Whatever order wins, the stored result must be consistent:
    // a project in VOTING always has tasks adding up to exactly 100.
    await add(60);
    await add(40);

    for (let round = 0; round < 5; round += 1) {
      const outcome = await Promise.all([
        submitProject(projectId, authorId),
        addProjectTask(projectId, authorId, task(1)),
        addProjectTask(projectId, authorId, task(1))
      ]);

      const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
      const tasks = await listProjectTasks(projectId);
      const total = tasks.reduce((sum, item) => sum + item.percent, 0);

      if (project.status === 'VOTING') {
        expect(total).toBe(100);
        expect(outcome[0].success).toBe(true);
        break;
      }

      // The tasks won the race: the submission was refused, so the total was not 100.
      expect(outcome[0]).toMatchObject({ success: false, reason: 'INVALID_PROJECT' });
      expect(total).not.toBe(100);

      await prisma.projectTask.deleteMany({ where: { projectId, percent: 1 } });
    }
  });

  it('keeps the total consistent when the author adds tasks concurrently', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => addProjectTask(projectId, authorId, task(10)))
    );

    expect(results.every((result) => result.success)).toBe(true);
    expect(await listProjectTasks(projectId)).toHaveLength(10);
    expect(await submitProject(projectId, authorId)).toMatchObject({ success: true });
  });
});
