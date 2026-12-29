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
  // A voting restricts deleting its community, its project, its events and its voters, and a
  // vote restricts deleting its voter, so votes go first, then the voting, then the events.
  if (communityNames.length > 0 || userEmails.length > 0) {
    const proposalWhere = {
      OR: [
        { community: { name: { in: communityNames } } },
        { event: { author: { email: { in: userEmails } } } },
        { voters: { some: { user: { email: { in: userEmails } } } } }
      ]
    };

    await prisma.vote.deleteMany({ where: { voter: { proposal: proposalWhere } } });
    await prisma.proposalVoter.deleteMany({ where: { proposal: proposalWhere } });
    await prisma.proposal.deleteMany({ where: proposalWhere });
  }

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
