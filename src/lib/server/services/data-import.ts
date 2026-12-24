import type { ImportedProject } from '../../data/import';
import { getPrisma } from '../db';
import { lockCommunity, lockMembership } from './community-lifecycle';

export type ImportResult =
  { ok: true; projects: number; tasks: number } | { ok: false; error: 'not_member' };

// Creates drafts of the person who imports, in a community where they could create them by
// hand. All in one transaction: a failure leaves nothing behind.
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
        where: { communityId, userId, status: 'ACTIVE', community: { deletedAt: null } },
        select: { id: true }
      });

      if (!membership) return { ok: false, error: 'not_member' } as const;

      // One millisecond apart, so the lists keep the order of the file.
      const start = Date.now();
      let tasks = 0;

      for (const [index, project] of projects.entries()) {
        await tx.project.create({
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
          }
        });
        tasks += project.tasks.length;
      }

      return { ok: true, projects: projects.length, tasks } as const;
    },
    { timeout: 20_000 }
  );
}
