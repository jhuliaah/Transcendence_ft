// Dependency of the page data that can change while the page is open (notifications, join
// requests, invitations, friendships and members). Only these loads are refreshed, so pages with
// forms, such as the project ones, are not reloaded under the person typing.
export const LIVE_DATA = 'app:live-data';
