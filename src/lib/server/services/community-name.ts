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

  const existing = await tx.community.findFirst({
    where: {
      visibility: 'PUBLIC',
      deletedAt: null,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptCommunityId && { id: { not: exceptCommunityId } })
    },
    select: { id: true }
  });

  return existing !== null;
}
