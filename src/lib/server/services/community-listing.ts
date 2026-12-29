import { Prisma } from '../generated/prisma/client';
import { getPrisma } from '../db';

import type { CommunitySearch } from '../../schemas/community-search';
import { PAGE_SIZE } from '../../schemas/community-search';

import type {
  CommunityDetails,
  CommunityListItem,
  CommunityRole,
  Participation
} from '../../types/community';

export type { CommunityDetails, CommunityListItem, Participation };

export type GetCommunityDetailsResult =
  | { success: true; community: CommunityDetails }
  | { success: false; reason: 'COMMUNITY_NOT_FOUND' };

type ViewerMembership = { status: string; role: CommunityRole; removedAt: Date | null } | undefined;

function toParticipation(
  membership: ViewerMembership,
  hasPendingInvitation: boolean
): Participation {
  if (membership?.status === 'ACTIVE') {
    return { status: 'MEMBER', role: membership.role };
  }

  if (hasPendingInvitation) {
    return { status: 'INVITED' };
  }

  if (membership?.status === 'PENDING') {
    return { status: 'PENDING_REQUEST' };
  }

  // Before REJECTED: who was removed and had the request to come back refused is still removed.
  if (membership?.status === 'REMOVED' || membership?.removedAt) {
    return { status: 'REMOVED' };
  }

  if (membership?.status === 'REJECTED') {
    return { status: 'REJECTED' };
  }

  return { status: 'NONE' };
}

// Conta somente membros ativos. Pedidos pendentes e removidos não entram na contagem.
const activeMemberCount = {
  _count: {
    select: {
      memberships: { where: { status: 'ACTIVE' as const } }
    }
  }
};

// `query` filtra parte do nome, ignorando maiúsculas/minúsculas.
export async function listPublicCommunities(
  viewerId: string | null,
  query = ''
): Promise<CommunityListItem[]> {
  const communities = await getPrisma().community.findMany({
    where: {
      visibility: 'PUBLIC',
      deletedAt: null,
      ...(query && { name: { contains: query, mode: 'insensitive' as const } })
    },
    orderBy: { createdAt: 'desc' },
    select: listSelect(viewerId)
  });

  return communities.map(toListItem);
}

function listSelect(viewerId: string | null) {
  return {
    id: true,
    name: true,
    description: true,
    ...activeMemberCount,
    memberships: {
      where: { userId: viewerId ?? '' },
      select: { status: true, role: true, removedAt: true }
    },
    invitations: {
      where: {
        invitedUserId: viewerId ?? '',
        status: 'PENDING',
        expiresAt: { gt: new Date() }
      },
      select: { id: true }
    }
  } satisfies Prisma.CommunitySelect;
}

type ListRow = Prisma.CommunityGetPayload<{ select: ReturnType<typeof listSelect> }>;

function toListItem(community: ListRow): CommunityListItem {
  return {
    id: community.id,
    name: community.name,
    description: community.description,
    memberCount: community._count.memberships,
    participation: toParticipation(community.memberships[0], community.invitations.length > 0)
  };
}

export type CommunitySearchResult = {
  communities: CommunityListItem[];
  total: number;
  page: number;
  pageCount: number;
};

function searchWhere(viewerId: string | null, search: CommunitySearch): Prisma.CommunityWhereInput {
  const contains = { contains: search.q, mode: 'insensitive' as const };
  const activeViewer = { userId: viewerId ?? '', status: 'ACTIVE' as const };

  return {
    visibility: 'PUBLIC',
    deletedAt: null,
    ...(search.q && { OR: [{ name: contains }, { description: contains }] }),
    ...(search.entry !== 'all' && { joinPolicy: search.entry === 'open' ? 'OPEN' : 'APPROVAL' }),
    ...(viewerId && search.mine === 'member' && { memberships: { some: activeViewer } }),
    ...(viewerId && search.mine === 'other' && { memberships: { none: activeViewer } })
  };
}

/**
 * Cria os filtros equivalentes aos de searchWhere para a consulta SQL
 * de ordenação por membros.
 *
 * Os valores externos são sempre enviados como parâmetros SQL.
 * Os caracteres !, % e _ são escapados para a busca textual ser literal.
 */
function memberSearchConditions(viewerId: string | null, search: CommunitySearch): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`c."visibility" = 'PUBLIC'`,
    Prisma.sql`c."deletedAt" IS NULL`
  ];

  if (search.q) {
    const escapedQuery = search.q.replace(/[!%_]/g, '!$&');
    const pattern = `%${escapedQuery}%`;

    conditions.push(
      Prisma.sql`(
        c."name" ILIKE ${pattern} ESCAPE '!'
        OR c."description" ILIKE ${pattern} ESCAPE '!'
      )`
    );
  }

  if (search.entry !== 'all') {
    const joinPolicy = search.entry === 'open' ? 'OPEN' : 'APPROVAL';
    conditions.push(Prisma.sql`c."joinPolicy" = ${joinPolicy}`);
  }

  if (viewerId && search.mine === 'member') {
    conditions.push(Prisma.sql`
      EXISTS (
        SELECT 1
        FROM "CommunityMembership" viewer_membership
        WHERE viewer_membership."communityId" = c."id"
          AND viewer_membership."userId" = ${viewerId}
          AND viewer_membership."status" = 'ACTIVE'
      )
    `);
  }

  if (viewerId && search.mine === 'other') {
    conditions.push(Prisma.sql`
      NOT EXISTS (
        SELECT 1
        FROM "CommunityMembership" viewer_membership
        WHERE viewer_membership."communityId" = c."id"
          AND viewer_membership."userId" = ${viewerId}
          AND viewer_membership."status" = 'ACTIVE'
      )
    `);
  }

  return conditions;
}

/**
 * Ordena e pagina no PostgreSQL, sem carregar todas as comunidades
 * correspondentes para a memória da aplicação.
 */
async function idsByMembers(
  tx: Prisma.TransactionClient,
  viewerId: string | null,
  search: CommunitySearch,
  skip: number
): Promise<string[]> {
  const conditions = memberSearchConditions(viewerId, search);
  const whereClause = Prisma.join(conditions, ' AND ');

  const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT c."id" AS "id"
    FROM "Community" c
    LEFT JOIN (
      SELECT
        "communityId",
        COUNT(*)::int AS "memberCount"
      FROM "CommunityMembership"
      WHERE "status" = 'ACTIVE'
      GROUP BY "communityId"
    ) active_members
      ON active_members."communityId" = c."id"
    WHERE ${whereClause}
    ORDER BY
      COALESCE(active_members."memberCount", 0) DESC,
      c."name" ASC,
      c."id" ASC
    LIMIT ${PAGE_SIZE}
    OFFSET ${skip}
  `);

  return rows.map((row) => row.id);
}

export async function searchPublicCommunities(
  viewerId: string | null,
  search: CommunitySearch
): Promise<CommunitySearchResult> {
  const prisma = getPrisma();
  const where = searchWhere(viewerId, search);
  const select = listSelect(viewerId);

  return prisma.$transaction(
    async (tx) => {
      const total = await tx.community.count({ where });
      const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

      // Uma página além do fim apresenta a última página disponível.
      const page = Math.min(search.page, pageCount);
      const skip = (page - 1) * PAGE_SIZE;

      let rows: ListRow[];

      if (search.sort === 'members') {
        const ids = await idsByMembers(tx, viewerId, search, skip);

        if (ids.length === 0) {
          rows = [];
        } else {
          const found = await tx.community.findMany({
            where: { id: { in: ids } },
            select
          });

          const byId = new Map(found.map((row) => [row.id, row]));
          rows = ids.flatMap((id) => {
            const row = byId.get(id);
            return row ? [row] : [];
          });
        }
      } else {
        rows = await tx.community.findMany({
          where,
          orderBy:
            search.sort === 'name'
              ? [{ name: 'asc' }, { id: 'asc' }]
              : [{ createdAt: 'desc' }, { id: 'asc' }],
          skip,
          take: PAGE_SIZE,
          select
        });
      }

      return {
        communities: rows.map(toListItem),
        total,
        page,
        pageCount
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead
    }
  );
}

export async function getCommunityDetails(
  communityId: string,
  viewerId: string | null
): Promise<GetCommunityDetailsResult> {
  const now = new Date();

  const community = await getPrisma().community.findFirst({
    where: { id: communityId, deletedAt: null },
    select: {
      id: true,
      name: true,
      description: true,
      visibility: true,
      joinPolicy: true,
      createdAt: true,
      ...activeMemberCount,
      memberships: {
        where: {
          OR: [{ userId: viewerId ?? '' }, { role: 'OWNER', status: 'ACTIVE' }]
        },
        select: {
          userId: true,
          status: true,
          role: true,
          removedAt: true,
          user: { select: { name: true } }
        }
      },
      invitations: {
        where: { invitedUserId: viewerId ?? '', status: 'PENDING', expiresAt: { gt: now } },
        select: { id: true }
      }
    }
  });

  if (!community) {
    return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
  }

  const viewerMembership = viewerId
    ? community.memberships.find((membership) => membership.userId === viewerId)
    : undefined;

  const owner = community.memberships.find(
    (membership) => membership.role === 'OWNER' && membership.status === 'ACTIVE'
  );

  const participation = toParticipation(viewerMembership, community.invitations.length > 0);

  // Comunidade privada: somente membros ativos e convidados podem visualizar.
  if (
    community.visibility === 'PRIVATE' &&
    participation.status !== 'MEMBER' &&
    participation.status !== 'INVITED'
  ) {
    return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
  }

  return {
    success: true,
    community: {
      id: community.id,
      name: community.name,
      description: community.description,
      visibility: community.visibility,
      joinPolicy: community.joinPolicy,
      createdAt: community.createdAt,
      memberCount: community._count.memberships,
      ownerName: owner?.user.name ?? null,
      participation
    }
  };
}

export type MyCommunity = { id: string; name: string; role: CommunityRole };

// Comunidades das quais o usuário participa atualmente.
export async function listMyCommunities(userId: string): Promise<MyCommunity[]> {
  const memberships = await getPrisma().communityMembership.findMany({
    where: { userId, status: 'ACTIVE', community: { deletedAt: null } },
    orderBy: { community: { name: 'asc' } },
    select: { role: true, community: { select: { id: true, name: true } } }
  });

  return memberships.map(({ role, community }) => ({ ...community, role }));
}
