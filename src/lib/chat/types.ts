// The language spoken by the chat client and server. Shared by both sides, so it must not
// import anything from the server.

// What the client sends: no author, id or time. Those are decided by the server only.
export type EventDraft = {
  kind: number;
  tags: string[][];
  content: string;
};

// What the server saves and broadcasts.
export type ChatEvent = EventDraft & {
  id: string;
  // Arrival order, assigned by the database.
  seq: number;
  authorId: string;
  // ISO string: JSON has no date type.
  createdAt: string;
};

export type ErrorCode =
  | 'binary_not_allowed'
  | 'too_large'
  | 'not_json'
  | 'unknown_type'
  | 'bad_community'
  | 'bad_event'
  | 'bad_kind'
  | 'bad_tags'
  | 'missing_community'
  | 'bad_reply_tag'
  | 'empty_content'
  | 'content_too_long'
  | 'not_member'
  | 'bad_reply'
  | 'rate_limited'
  | 'server_error';

// Client -> server. `ref` is a random text the client invents to match an error to a message.
export type ClientMessage =
  | { type: 'join'; communityId: string }
  | { type: 'event'; event: EventDraft; ref?: string }
  // Asks who among the friends is online and to be told when that changes.
  | { type: 'presence' };

// Server -> client.
export type ServerMessage =
  | { type: 'event'; event: ChatEvent }
  | { type: 'history_end'; communityId: string }
  // Which friends are online now, then one message for each change.
  | { type: 'presence_snapshot'; online: string[] }
  | { type: 'presence'; userId: string; online: boolean }
  | { type: 'error'; code: ErrorCode; message: string; ref?: string };

export type Result<T, E = ErrorCode> = { ok: true; value: T } | { ok: false; error: E };

// Close codes in the private range (4000-4999), so the client knows a close was on purpose.
export const CLOSE_CODES = {
  SESSION_ENDED: 4001,
  REMOVED: 4003
} as const;

// One line of the conversation list: a community and its latest message.
export type ChatConversation = {
  id: string;
  name: string;
  // Messages from other people since the person last had this chat open.
  unreadCount: number;
  lastMessage: {
    content: string;
    createdAt: Date;
    authorId: string;
    authorName: string | null;
  } | null;
};
