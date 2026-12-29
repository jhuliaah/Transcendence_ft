import { getPrisma } from '../db';
import { can } from '../permissions/community-permissions';

// Active membership in a community that was not removed. Database errors go up: the caller
// answers server_error.
export async function isActiveMember(userId: string, communityId: string): Promise<boolean> {
  const membership = await getPrisma().communityMembership.findFirst({
    where: { userId, communityId, status: 'ACTIVE', community: { deletedAt: null } },
    select: { role: true }
  });

  return membership !== null && can(membership.role, 'message:send');
}

// The replied event exists and belongs to the same community.
export async function checkReplyTarget(eventId: string, communityId: string): Promise<boolean> {
  const event = await getPrisma().event.findFirst({
    where: { id: eventId, communityId },
    select: { id: true }
  });

  return event !== null;
}
