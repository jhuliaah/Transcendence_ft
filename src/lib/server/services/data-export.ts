import { getPrisma } from '../db';
import { toCsv } from '../../data/csv';
import { PROJECT_COLUMNS } from '../../data/import';

// Everything here is filtered by the person who asks. No function takes another id, so nobody
// can export someone else's data.

const CHAT_MESSAGE_KIND = 1;

export async function exportUserData(userId: string) {
  const prisma = getPrisma();

  const [profile, memberships, messages, projects] = await Promise.all([
    // Chosen field by field: the password hash and the sessions never leave the server.
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, email: true, createdAt: true }
    }),
    prisma.communityMembership.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { role: true, status: true, joinedAt: true, community: { select: { name: true } } }
    }),
    prisma.event.findMany({
      where: { authorId: userId, kind: CHAT_MESSAGE_KIND },
      orderBy: { seq: 'asc' },
      select: { content: true, createdAt: true, community: { select: { name: true } } }
    }),
    prisma.project.findMany({
      where: { authorId: userId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        communityShare: true,
        createdAt: true,
        community: { select: { name: true } },
        tasks: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            title: true,
            description: true,
            stack: true,
            capacity: true,
            percent: true
          }
        }
      }
    })
  ]);

  return {
    profile,
    communities: memberships.map(({ community, ...rest }) => ({ name: community.name, ...rest })),
    messages: messages.map(({ community, ...rest }) => ({
      community: community?.name ?? '',
      ...rest
    })),
    projects: projects.map(({ community, ...rest }) => ({ community: community.name, ...rest }))
  };
}

export type UserData = Awaited<ReturnType<typeof exportUserData>>;

export const CSV_DATASETS = ['projects', 'communities', 'messages', 'profile'] as const;
export type CsvDataset = (typeof CSV_DATASETS)[number];

const iso = (date: Date | null) => date?.toISOString() ?? null;

// A CSV is one table, so each kind of data is its own file.
export function toDatasetCsv(data: UserData, dataset: CsvDataset): string {
  switch (dataset) {
    case 'profile':
      return toCsv(
        ['name', 'email', 'createdAt'],
        [[data.profile.name, data.profile.email, iso(data.profile.createdAt)]]
      );
    case 'communities':
      return toCsv(
        ['name', 'role', 'status', 'joinedAt'],
        data.communities.map((c) => [c.name, c.role, c.status, iso(c.joinedAt)])
      );
    case 'messages':
      return toCsv(
        ['community', 'createdAt', 'content'],
        data.messages.map((m) => [m.community, iso(m.createdAt), m.content])
      );
    case 'projects':
      return toCsv(
        [...PROJECT_COLUMNS, 'projectId', 'community', 'status'],
        data.projects.flatMap((p) =>
          (p.tasks.length > 0 ? p.tasks : [null]).map((task) => [
            p.title,
            p.description,
            p.communityShare,
            task?.title ?? '',
            task?.description ?? '',
            task?.stack ?? '',
            task?.capacity ?? '',
            task?.percent ?? '',
            p.id,
            p.community,
            p.status
          ])
        )
      );
  }
}
