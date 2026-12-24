import type { CommunityRole } from '../permissions/community-permissions';
import { Prisma } from '../generated/prisma/client';

export type LockedCommunity =
  { state: 'ACTIVE'; id: string; name: string } | { state: 'DELETED' } | { state: 'NOT_FOUND' };

// Locks the community row inside a transaction and reports whether the community can still
// be used. This is the single place that decides "is this community alive?" for every write
// that depends on a community, so a removal and a dependent operation can never both win:
//
//  - 'SHARE': dependent writes (invitations, join requests, member removal...). Many of them
//    can run at the same time, but none can run while a removal holds the lock.
//  - 'UPDATE': the removal itself (and operations that already serialise on the row, such as
//    settings and leave). It waits for the dependent writes and blocks new ones.
//
// The state is read AFTER the lock is granted, so a writer that waited on a removal sees
// `deletedAt` already set and stops. Postgres default isolation (READ COMMITTED) makes this
// re-read see the committed removal.
export async function lockCommunity(
  tx: Prisma.TransactionClient,
  communityId: string,
  mode: 'SHARE' | 'UPDATE' = 'SHARE'
): Promise<LockedCommunity> {
  const lock = mode === 'UPDATE' ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`;

  const rows = await tx.$queryRaw<Array<{ id: string; name: string; deletedAt: Date | null }>>`
    SELECT id, name, "deletedAt"
    FROM "Community"
    WHERE id = ${communityId}
    ${lock}
  `;

  const community = rows[0];

  if (!community) {
    return { state: 'NOT_FOUND' };
  }

  if (community.deletedAt) {
    return { state: 'DELETED' };
  }

  return { state: 'ACTIVE', id: community.id, name: community.name };
}

// Locks the membership of whoever is acting, until the end of the transaction, and returns its
// role (null when it is not active). A removal of this person waits for the write to finish,
// and a write that waited on a removal sees it here. Without the lock, the membership could be
// read as active and the write saved after the removal. Lock the community first.
export async function lockMembership(
  tx: Prisma.TransactionClient,
  communityId: string,
  userId: string
): Promise<{ role: CommunityRole } | null> {
  const rows = await tx.$queryRaw<Array<{ role: CommunityRole }>>`
    SELECT role
    FROM "CommunityMembership"
    WHERE "communityId" = ${communityId} AND "userId" = ${userId} AND status = 'ACTIVE'
    FOR SHARE
  `;

  return rows?.[0] ?? null;
}
