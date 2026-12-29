import { getPrisma } from '../db';
import { can } from '../permissions/community-permissions';
import { listFriendIds } from './friendship';

export const INVITATION_CANDIDATE_LIMIT = 8;
export const INVITATION_SEARCH_MIN_LENGTH = 2;

export type InvitationCandidate = {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  invited: boolean;
};

export type InvitationCandidatesResult =
  | { success: true; source: 'friends' | 'search'; people: InvitationCandidate[] }
  | { success: false; reason: 'COMMUNITY_NOT_FOUND' | 'FORBIDDEN' };

export async function listInvitationCandidates(
  communityId: string,
  actorId: string,
  query: string
): Promise<InvitationCandidatesResult> {
  const prisma = getPrisma();

  const community = await prisma.community.findUnique({
    where: { id: communityId },
    select: { deletedAt: true }
  });

  if (!community || community.deletedAt) {
    return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
  }

  const actor = await prisma.communityMembership.findUnique({
    where: { userId_communityId: { userId: actorId, communityId } },
    select: { role: true, status: true }
  });

  if (!actor || actor.status !== 'ACTIVE') {
    return { success: false, reason: 'COMMUNITY_NOT_FOUND' };
  }

  if (!can(actor.role, 'invitation:send')) {
    return { success: false, reason: 'FORBIDDEN' };
  }

  const search = query.trim();
  const source = search.length >= INVITATION_SEARCH_MIN_LENGTH ? 'search' : 'friends';
  const friendIds = source === 'friends' ? await listFriendIds(actorId) : [];

  const rows = await prisma.user.findMany({
    where: {
      id: source === 'friends' ? { in: friendIds, not: actorId } : { not: actorId },
      ...(source === 'search' && { name: { contains: search, mode: 'insensitive' } }),
      communityMemberships: { none: { communityId, status: 'ACTIVE' } }
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: INVITATION_CANDIDATE_LIMIT,
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      receivedInvitations: {
        where: { communityId, status: 'PENDING', expiresAt: { gt: new Date() } },
        select: { id: true },
        take: 1
      }
    }
  });

  return {
    success: true,
    source,
    people: rows.map((row) => ({
      id: row.id,
      name: row.name,
      avatarUrl: row.avatarUrl,
      invited: row.receivedInvitations.length > 0
    }))
  };
}
