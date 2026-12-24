import {
  FRIENDSHIP_KIND,
  orderPair,
  PERSON_TAG,
  relationFor,
  type FriendshipAction,
  type Relation
} from '../../friends/relation';
import { getPrisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { createNotifications } from './notification';

export type FriendshipError =
  'self' | 'user_not_found' | 'already_exists' | 'already_received' | 'not_allowed';

export type FriendshipResult =
  { ok: true; relation: Relation } | { ok: false; error: FriendshipError };

export type FriendSummary = {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  since: Date;
};

const personSelect = { id: true, name: true, avatarUrl: true } as const;

function pairWhere(a: string, b: string) {
  const [userAId, userBId] = orderPair(a, b);
  return { userAId, userBId };
}

export async function getRelation(viewerId: string, otherId: string): Promise<Relation> {
  if (viewerId === otherId) return 'none';

  const friendship = await getPrisma().friendship.findUnique({
    where: { userAId_userBId: pairWhere(viewerId, otherId) },
    select: { requesterId: true, status: true }
  });

  return relationFor(viewerId, friendship);
}

// Every action appends one event (kind 4200) with who acted, the other person and the action.
// The event is the history; the Friendship row is only the current state.
async function recordEvent(
  tx: Prisma.TransactionClient,
  actorId: string,
  otherId: string,
  action: FriendshipAction
) {
  return tx.event.create({
    data: {
      communityId: null,
      authorId: actorId,
      kind: FRIENDSHIP_KIND,
      tags: [[PERSON_TAG, otherId]],
      content: action
    },
    select: { id: true }
  });
}

async function actorName(tx: Prisma.TransactionClient, actorId: string): Promise<string> {
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { name: true } });
  return actor?.name ?? 'Alguém';
}

// Thrown inside a transaction to undo it when the situation does not allow the action.
class NotAllowed extends Error {}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export async function sendFriendRequest(fromId: string, toId: string): Promise<FriendshipResult> {
  if (fromId === toId) return { ok: false, error: 'self' };

  const prisma = getPrisma();
  const target = await prisma.user.findUnique({ where: { id: toId }, select: { id: true } });
  if (!target) return { ok: false, error: 'user_not_found' };

  try {
    await prisma.$transaction(async (tx) => {
      // The unique pair refuses a second row, even when both people click at the same time.
      await tx.friendship.create({
        data: { ...pairWhere(fromId, toId), requesterId: fromId, status: 'PENDING' }
      });

      const event = await recordEvent(tx, fromId, toId, 'request');
      const name = await actorName(tx, fromId);

      await createNotifications(tx, {
        userIds: [toId],
        type: 'FRIEND_REQUEST',
        title: 'Novo pedido de amizade',
        message: `${name} quer ser seu amigo no Arenium.`,
        eventKey: `friendship:${event.id}`,
        resourceType: 'USER',
        resourceId: fromId
      });
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;

    // A row already exists: tell the page what it is, so it shows the right button.
    const relation = await getRelation(fromId, toId);
    return { ok: false, error: relation === 'received' ? 'already_received' : 'already_exists' };
  }

  return { ok: true, relation: 'sent' };
}

export async function acceptFriendRequest(
  userId: string,
  otherId: string
): Promise<FriendshipResult> {
  return runTransition(async (tx) => {
    // Only a pending request made by the other person can be accepted.
    const { count } = await tx.friendship.updateMany({
      where: { ...pairWhere(userId, otherId), status: 'PENDING', requesterId: otherId },
      data: { status: 'ACCEPTED', acceptedAt: new Date() }
    });
    if (count === 0) throw new NotAllowed();

    const event = await recordEvent(tx, userId, otherId, 'accept');
    const name = await actorName(tx, userId);

    await createNotifications(tx, {
      userIds: [otherId],
      type: 'FRIEND_ACCEPTED',
      title: 'Pedido de amizade aceito',
      message: `${name} aceitou seu pedido de amizade.`,
      eventKey: `friendship:${event.id}`,
      resourceType: 'USER',
      resourceId: userId
    });

    return 'friends';
  });
}

export function rejectFriendRequest(userId: string, otherId: string): Promise<FriendshipResult> {
  return deleteWhen(userId, otherId, 'reject', { status: 'PENDING', requesterId: otherId });
}

export function cancelFriendRequest(userId: string, otherId: string): Promise<FriendshipResult> {
  return deleteWhen(userId, otherId, 'cancel', { status: 'PENDING', requesterId: userId });
}

export function removeFriend(userId: string, otherId: string): Promise<FriendshipResult> {
  return deleteWhen(userId, otherId, 'remove', { status: 'ACCEPTED' });
}

// Deletes the row only if it is still in the expected situation. Checking and deleting in one
// statement leaves no gap for another request to change it in between.
function deleteWhen(
  userId: string,
  otherId: string,
  action: FriendshipAction,
  condition: Prisma.FriendshipWhereInput
): Promise<FriendshipResult> {
  return runTransition(async (tx) => {
    const { count } = await tx.friendship.deleteMany({
      where: { ...pairWhere(userId, otherId), ...condition }
    });
    if (count === 0) throw new NotAllowed();

    await recordEvent(tx, userId, otherId, action);
    return 'none';
  });
}

async function runTransition(
  work: (tx: Prisma.TransactionClient) => Promise<Relation>
): Promise<FriendshipResult> {
  try {
    const relation = await getPrisma().$transaction(work);
    return { ok: true, relation };
  } catch (error) {
    if (error instanceof NotAllowed) return { ok: false, error: 'not_allowed' };
    throw error;
  }
}

function otherPerson<T>(userId: string, row: { userAId: string; userA: T; userB: T }): T {
  return row.userAId === userId ? row.userB : row.userA;
}

export async function listFriendIds(userId: string): Promise<string[]> {
  const rows = await getPrisma().friendship.findMany({
    where: { status: 'ACCEPTED', OR: [{ userAId: userId }, { userBId: userId }] },
    select: { userAId: true, userBId: true }
  });

  return rows.map((row) => (row.userAId === userId ? row.userBId : row.userAId));
}

export async function listFriends(userId: string): Promise<FriendSummary[]> {
  const rows = await getPrisma().friendship.findMany({
    where: { status: 'ACCEPTED', OR: [{ userAId: userId }, { userBId: userId }] },
    select: {
      userAId: true,
      acceptedAt: true,
      createdAt: true,
      userA: { select: personSelect },
      userB: { select: personSelect }
    }
  });

  return rows
    .map((row) => ({ ...otherPerson(userId, row), since: row.acceptedAt ?? row.createdAt }))
    .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR'));
}

export async function listReceivedRequests(userId: string): Promise<FriendSummary[]> {
  const rows = await getPrisma().friendship.findMany({
    where: {
      status: 'PENDING',
      requesterId: { not: userId },
      OR: [{ userAId: userId }, { userBId: userId }]
    },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true, requester: { select: personSelect } }
  });

  return rows.map((row) => ({ ...row.requester, since: row.createdAt }));
}
