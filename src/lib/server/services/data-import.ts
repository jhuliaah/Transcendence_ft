import type { ImportedProject } from '../../data/import';
import { getPrisma } from '../db';
import { lockCommunity, lockMembership } from './community-lifecycle';
import { recordCommunityEvent } from './community-event';
import { createNotifications } from './notification';

export type ImportResult =
  { ok: true; projects: number; tasks: number } | { ok: false; error: 'not_member' };

// Creates drafts of the person who imports, in a community where they could create them by
// hand. Projects, event history and notifications are committed in the same transaction.
export async function importProjects(
  userId: string,
  communityId: string,
  projects: ImportedProject[]
): Promise<ImportResult> {
  return getPrisma().$transaction(
    async (tx) => {
      await lockCommunity(tx, communityId, 'SHARE');
      await lockMembership(tx, communityId, userId);

      const membership = await tx.communityMembership.findFirst({
        where: {
          communityId,
          userId,
          status: 'ACTIVE',
          community: { deletedAt: null }
        },
        select: {
          id: true,
          community: { select: { name: true } }
        }
      });

      if (!membership) return { ok: false, error: 'not_member' } as const;

      // One millisecond apart, so the lists keep the order of the file.
      const start = Date.now();
      let tasks = 0;
      const createdProjectIds: string[] = [];

      for (const [index, project] of projects.entries()) {
        const created = await tx.project.create({
          data: {
            communityId,
            authorId: userId,
            title: project.title,
            description: project.description,
            communityShare: project.communityShare,
            createdAt: new Date(start + index),
            tasks: {
              create: project.tasks.map((task, position) => ({
                ...task,
                createdAt: new Date(start + position)
              }))
            }
          },
          select: { id: true }
        });

        createdProjectIds.push(created.id);
        tasks += project.tasks.length;
      }

      if (createdProjectIds.length > 0) {
        const event = await recordCommunityEvent(tx, {
          communityId,
          actorId: userId,
          type: 'PROJECTS_IMPORTED',
          entityType: 'PROJECT',
          entityId: createdProjectIds[0],
          payload: {
            projectCount: createdProjectIds.length,
            taskCount: tasks,
            projectIds: createdProjectIds
          }
        });

        const recipients = await tx.communityMembership.findMany({
          where: {
            communityId,
            status: 'ACTIVE',
            userId: { not: userId }
          },
          select: { userId: true }
        });

        const projectWord = createdProjectIds.length === 1 ? 'projeto' : 'projetos';
        const message = `${createdProjectIds.length} ${projectWord} foram importados para a comunidade "${membership.community.name}".`;

        await createNotifications(tx, {
          userIds: recipients.map((recipient) => recipient.userId),
          type: 'PROJECTS_IMPORTED',
          title: 'Projetos importados',
          message,
          eventKey: `community-event:${event.id}`,
          resourceType: 'community',
          resourceId: communityId
        });
      }

      return {
        ok: true,
        projects: projects.length,
        tasks
      } as const;
    },
    { timeout: 20_000 }
  );
}
