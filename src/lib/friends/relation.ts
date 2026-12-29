// Friendship rules that need no database: shared by the server and the pages.

// Friendship events live in the Event table, like the chat, with no community.
export const FRIENDSHIP_KIND = 4200;
// The other person of the action, as in Nostr's "p" tag.
export const PERSON_TAG = 'p';

export const FRIENDSHIP_ACTIONS = ['request', 'accept', 'reject', 'cancel', 'remove'] as const;
export type FriendshipAction = (typeof FRIENDSHIP_ACTIONS)[number];

// What one person sees about another:
// - none: no link;
// - sent: I asked and wait for an answer;
// - received: the other person asked me;
// - friends: both agreed.
export type Relation = 'none' | 'sent' | 'received' | 'friends';

export type FriendshipState = {
  requesterId: string;
  status: 'PENDING' | 'ACCEPTED';
};

// The pair is always stored smaller id first, so both directions land on the same row.
export function orderPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function relationFor(viewerId: string, friendship: FriendshipState | null): Relation {
  if (!friendship) return 'none';
  if (friendship.status === 'ACCEPTED') return 'friends';
  return friendship.requesterId === viewerId ? 'sent' : 'received';
}

// Which action fits which situation. Anything else is refused.
const ALLOWED: Record<FriendshipAction, Relation> = {
  request: 'none',
  accept: 'received',
  reject: 'received',
  cancel: 'sent',
  remove: 'friends'
};

export function canApply(action: FriendshipAction, relation: Relation): boolean {
  return ALLOWED[action] === relation;
}

export function isFriendshipAction(value: unknown): value is FriendshipAction {
  return FRIENDSHIP_ACTIONS.some((action) => action === value);
}
