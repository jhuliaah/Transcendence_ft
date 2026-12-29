import type { Prisma } from '../generated/prisma/client';

export const PUBLIC_NAME_TAKEN_MESSAGE = 'Já existe uma comunidade pública com esse nome.';

export async function isPublicNameTaken(
  tx: Prisma.TransactionClient,
  name: string,
  exceptCommunityId?: string
): Promise<boolean> {
  await tx.$queryRaw`
    SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`public-community-name:${name.toLowerCase()}`}, 0))
  `;

  // Compared with lower() and not with Prisma's insensitive `equals`: that one becomes an ILIKE,
  // where `_`, `%` and `\` in a name work as wildcards.
  const existing = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM "Community"
    WHERE visibility = 'PUBLIC'
      AND "deletedAt" IS NULL
      AND lower(name) = lower(${name})
      AND id <> ${exceptCommunityId ?? ''}
    LIMIT 1
  `;

  return existing.length > 0;
}
