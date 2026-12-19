import { getPrisma } from '../db';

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
  const now = new Date();

  const communities = await getPrisma().community.findMany({
    where: {
      visibility: 'PUBLIC',
      deletedAt: null,
      ...(query && { name: { contains: query, mode: 'insensitive' as const } })
    },
    orderBy: { createdAt: 'desc' },
    select: {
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
        where: { invitedUserId: viewerId ?? '', status: 'PENDING', expiresAt: { gt: now } },
        select: { id: true }
      }
    }
  });

  return communities.map((community) => ({
    id: community.id,
    name: community.name,
    description: community.description,
    memberCount: community._count.memberships,
    participation: toParticipation(community.memberships[0], community.invitations.length > 0)
  }));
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
