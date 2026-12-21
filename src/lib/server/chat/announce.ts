import type { WrittenEvent } from '../services/voting';
import { broadcastEvent } from './publish';
import { toChatEvent } from './store';

// Tells the people who have the conversation open about events the server wrote itself (a
// proposal, a vote, a result). Called after the transaction that wrote them has committed, so
// nobody sees an event that was undone. A failure here must never undo or fail the action:
// the events are saved, and whoever misses the broadcast sees them the next time they load.
export function announceEvents(communityId: string, events: readonly WrittenEvent[]): void {
  for (const event of events) {
    try {
      broadcastEvent(communityId, toChatEvent(event));
    } catch (error) {
      console.warn('[chat] could not announce an event', error);
    }
  }
}
