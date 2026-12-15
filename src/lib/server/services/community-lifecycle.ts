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
