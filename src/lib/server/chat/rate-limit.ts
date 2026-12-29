import { RATE_LIMIT } from '../../chat/limits';
import { chatState } from './state';

// Counted per user, not per connection, so opening more tabs does not multiply the limit.
// Sliding window: only publishes in the last `windowMs` count.
export function checkRateLimit(
  userId: string,
  now: number,
  store: Map<string, number[]> = chatState().recentPublishes
): boolean {
  const recent = (store.get(userId) ?? []).filter((time) => now - time < RATE_LIMIT.windowMs);

  if (recent.length >= RATE_LIMIT.maxMessages) {
    store.set(userId, recent);
    return false;
  }

  recent.push(now);
  store.set(userId, recent);
  return true;
}
