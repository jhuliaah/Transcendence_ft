import { getPrisma } from '../db';
import type { Prisma } from '../generated/prisma/client';

// Event types are plain strings so new ones can be added without a migration. This list is
// only a convenience for the types that already exist.
export const COMMUNITY_EVENT_TYPES = {
  COMMUNITY_DELETED: 'COMMUNITY_DELETED'
} as const;

export interface RecordCommunityEventInput {
  communityId: string;
  // Null/omitted for events caused by the system itself.
  actorId?: string | null;
  type: string;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown>;
}

const EVENT_TYPE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

// The history is not the place for secrets or personal data. Anything that identifies a
// credential is rejected so a careless caller fails in tests instead of leaking in production.
const SENSITIVE_KEY_PATTERN = /password|passwd|secret|token|cookie|session|authorization|api_?key/i;

export class InvalidCommunityEventError extends Error {}

function assertSafePayload(value: unknown, path = 'payload'): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertSafePayload(item, `${path}[${index}]`));
    return;
  }

  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        throw new InvalidCommunityEventError(`${path}.${key} looks like sensitive data`);
      }
      assertSafePayload(nested, `${path}.${key}`);
    }
  }
}

// Runs inside the caller's transaction: if the domain operation rolls back, the event goes
// with it. It only inserts; there is deliberately no update or delete counterpart.
export async function recordCommunityEvent(
  tx: Prisma.TransactionClient,
  input: RecordCommunityEventInput
) {
  if (!EVENT_TYPE_PATTERN.test(input.type)) {
    throw new InvalidCommunityEventError('type must be UPPER_SNAKE_CASE');
  }

  const payload = input.payload ?? {};
  assertSafePayload(payload);

  return tx.communityEvent.create({
    data: {
      communityId: input.communityId,
      actorId: input.actorId ?? null,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
      payload: payload as Prisma.InputJsonObject
    }
  });
}

export interface GetCommunityEventsOptions {
  limit?: number;
  // Id of the last event of the previous page; returns the events after it.
  afterId?: string;
}

// Oldest first. Ties on createdAt (events of one transaction) are broken by id.
export async function getCommunityEvents(
  communityId: string,
  options: GetCommunityEventsOptions = {}
) {
  const prisma = getPrisma();
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 50) || 1, 1), 200);

  return prisma.communityEvent.findMany({
    where: { communityId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: limit,
    ...(options.afterId && { cursor: { id: options.afterId }, skip: 1 })
  });
}
