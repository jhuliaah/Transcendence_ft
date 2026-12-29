import { redirect } from '@sveltejs/kit';
import { LIVE_DATA } from '../../lib/live-data';
import type { PageServerLoad } from './$types';
import { getNotifications } from '../../lib/server/services/notification';
import { getCommunityDetails } from '../../lib/server/services/community-listing';
import { getCommunityInvitation } from '../../lib/server/services/community-invitation';

export const load: PageServerLoad = async ({ locals, depends }) => {
  depends(LIVE_DATA);

  if (!locals.user) {
    redirect(303, '/login');
  }

  if (!locals.user.name) {
    redirect(303, '/completar-perfil');
  }

  const userId = locals.user.id;
  const notifications = await getNotifications(userId);

  const notificationsWithDestinations = await Promise.all(
    notifications.map(async (notification) => {
      let communityId: string | null = null;
      // Friendship notifications point to the profile of the other person.
      const profileId =
        notification.resourceType === 'USER' && notification.resourceId
          ? notification.resourceId
          : null;

      if (notification.resourceType === 'COMMUNITY' && notification.resourceId) {
        const result = await getCommunityDetails(notification.resourceId, userId);

        if (result.success) {
          communityId = result.community.id;
        }
      }

      if (notification.resourceType === 'COMMUNITY_INVITATION' && notification.resourceId) {
        const invitationResult = await getCommunityInvitation(notification.resourceId, userId);

        if (invitationResult.success) {
          const communityResult = await getCommunityDetails(
            invitationResult.invitation.community.id,
            userId
          );

          if (communityResult.success) {
            communityId = communityResult.community.id;
          }
        }
      }

      return {
        ...notification,
        communityId,
        profileId
      };
    })
  );

  return {
    notifications: notificationsWithDestinations
  };
};
