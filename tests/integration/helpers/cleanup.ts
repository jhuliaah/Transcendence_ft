import { getPrisma } from '../../../src/lib/server/db';

const prisma = getPrisma();

type CleanupTestDataInput = {
  userEmails?: string[];
  communityNames?: string[];
};

export async function cleanupTestData({
  userEmails = [],
  communityNames = []
}: CleanupTestDataInput) {
  // Chat events restrict deleting their community and author, so they go first.
  if (communityNames.length > 0 || userEmails.length > 0) {
    await prisma.event.deleteMany({
      where: {
        OR: [
          { community: { name: { in: communityNames } } },
          { author: { email: { in: userEmails } } }
        ]
      }
    });
  }

  if (communityNames.length > 0 || userEmails.length > 0) {
    await prisma.communityMembership.deleteMany({
      where: {
        OR: [
          { community: { name: { in: communityNames } } },
          { user: { email: { in: userEmails } } }
        ]
      }
    });
  }

  if (communityNames.length > 0) {
    await prisma.community.deleteMany({
      where: {
        name: { in: communityNames }
      }
    });
  }

  if (userEmails.length > 0) {
    await prisma.user.deleteMany({
      where: {
        email: { in: userEmails }
      }
    });
  }
}
