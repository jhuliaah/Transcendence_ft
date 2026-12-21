// Every chat limit lives here: no loose numbers in the middle of the code.

export const MAX_CONTENT_CHARS = 2000;

// Worst case: each character of the content becomes \uXXXX in JSON (6 bytes), plus the
// envelope (type, ref, tags). 2000 × 6 = 12,000 bytes, rounded up to 16 KiB.
export const MAX_RAW_MESSAGE_BYTES = 16 * 1024;

// What a client may publish: only messages. Votes arrive through a form action, which checks
// the rules; accepting kind 4111 here would let a vote skip them.
export const ACCEPTED_KINDS = [1] as const;

// What the history sends when someone opens the conversation: messages, proposals (4110) and
// results (4112). Votes (4111) are live only.
export const HISTORY_KINDS = [1, 4110, 4112] as const;

export const HISTORY_LIMIT = 50;

// Below nginx's 60 s proxy_read_timeout, so an idle chat is never cut.
export const PING_INTERVAL_MS = 30_000;

// Against spam: at most `maxMessages` per user in `windowMs`.
export const RATE_LIMIT = { maxMessages: 10, windowMs: 10_000 } as const;

export const MAX_TAGS = 10;

export const COMMUNITY_TAG = 'h';
export const REPLY_TAG = 'e';

export const RECONNECT_BASE_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;
