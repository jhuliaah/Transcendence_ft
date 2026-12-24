import { getPrisma } from '../db';

import type { Prisma } from '../generated/prisma/client';
import { PAGE_SIZE, type CommunitySearch } from '../../schemas/community-search';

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

type ViewerMembership = { status: string; role: CommunityRole } | undefined;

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

  if (membership?.status === 'REJECTED') {
    return { status: 'REJECTED' };
  }

  if (membership?.status === 'REMOVED') {
    return { status: 'REMOVED' };
  }

  return { status: 'NONE' };
}

// Sem membership (ou um status que ainda não tratamos) conta como sem vínculo.
// Conta só quem está ATIVO; pedidos pendentes e removidos não são membros.
const activeMemberCount = {
  _count: {
    select: {
      memberships: { where: { status: 'ACTIVE' as const } }
    }
  }
};

// `query` filters by part of the name, ignoring case. Empty lists all of them.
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
    // Sem login, o filtro por um id vazio não encontra nada: viewerId null → listas vazias.
    memberships: {
      where: { userId: viewerId ?? '' },
      select: { status: true, role: true }
    },
    invitations: {
      where: { invitedUserId: viewerId ?? '', status: 'PENDING', expiresAt: { gt: new Date() } },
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
    // Private and removed communities never appear, whatever the filters.
    visibility: 'PUBLIC',
    deletedAt: null,
    ...(search.q && { OR: [{ name: contains }, { description: contains }] }),
    ...(search.entry !== 'all' && { joinPolicy: search.entry === 'open' ? 'OPEN' : 'APPROVAL' }),
    // Visitors take part in nothing, so the filter only applies to who is logged in.
    ...(viewerId && search.mine === 'member' && { memberships: { some: activeViewer } }),
    ...(viewerId && search.mine === 'other' && { memberships: { none: activeViewer } })
  };
}

// The ids of one page, by number of active members. Prisma cannot order by a filtered count,
// so the matching ids and their counts are read and ordered here.
async function idsByMembers(where: Prisma.CommunityWhereInput, skip: number): Promise<string[]> {
  const rows = await getPrisma().community.findMany({
    where,
    select: { id: true, name: true, ...activeMemberCount }
  });

  return rows
    .sort(
      (a, b) =>
        b._count.memberships - a._count.memberships ||
        a.name.localeCompare(b.name, 'pt-BR') ||
        a.id.localeCompare(b.id)
    )
    .slice(skip, skip + PAGE_SIZE)
    .map((row) => row.id);
}

export async function searchPublicCommunities(
  viewerId: string | null,
  search: CommunitySearch
): Promise<CommunitySearchResult> {
  const prisma = getPrisma();
  const where = searchWhere(viewerId, search);
  const total = await prisma.community.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // A page past the end shows the last one.
  const page = Math.min(search.page, pageCount);
  const skip = (page - 1) * PAGE_SIZE;
  const select = listSelect(viewerId);

  let rows: ListRow[];

  if (search.sort === 'members') {
    const ids = await idsByMembers(where, skip);
    const found = await prisma.community.findMany({ where: { id: { in: ids } }, select });
    rows = ids.flatMap((id) => found.filter((row) => row.id === id));
  } else {
    rows = await prisma.community.findMany({
      where,
      // The id breaks ties, so a community never appears on two pages.
      orderBy:
        search.sort === 'name'
          ? [{ name: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'asc' }],
      skip,
      take: PAGE_SIZE,
      select
    });
  }

  return { communities: rows.map(toListItem), total, page, pageCount };
}

export async function getCommunityDetails(
  communityId: string,
  viewerId: string | null
): Promise<GetCommunityDetailsResult> {
  const now = new Date();

  // A removed community is reported exactly like one that never existed.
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

  // Comunidade privada: só membros ativos e convidados podem ver.
  // Para os demais respondemos "não encontrada", sem revelar que ela existe.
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
      // Mostramos só o nome do dono, nunca o e-mail (veja a Política de Privacidade).
      ownerName: owner?.user.name ?? null,
      participation
    }
  };
}

export type MyCommunity = { id: string; name: string; role: CommunityRole };

// The communities the user takes part in now: active membership, community not removed.
// Public or private, since the user is a member of all of them.
export async function listMyCommunities(userId: string): Promise<MyCommunity[]> {
  const memberships = await getPrisma().communityMembership.findMany({
    where: { userId, status: 'ACTIVE', community: { deletedAt: null } },
    orderBy: { community: { name: 'asc' } },
    select: { role: true, community: { select: { id: true, name: true } } }
  });

  return memberships.map(({ role, community }) => ({ ...community, role }));
}
