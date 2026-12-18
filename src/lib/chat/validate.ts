import { ACCEPTED_KINDS, COMMUNITY_TAG, MAX_CONTENT_CHARS, MAX_TAGS, REPLY_TAG } from './limits';
import type { ErrorCode, EventDraft, Result } from './types';

// Prisma ids (cuid): lowercase letters and digits.
export const ID_PATTERN = /^[a-z0-9]{20,40}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringMatrix(value: unknown): value is string[][] {
  return (
    Array.isArray(value) &&
    value.every((tag) => Array.isArray(tag) && tag.every((part) => typeof part === 'string'))
  );
}

function fail(error: ErrorCode): Result<EventDraft> {
  return { ok: false, error };
}

export function findTagValue(tags: string[][], name: string): string | undefined {
  return tags.find((tag) => tag[0] === name)?.[1];
}

// Checks only the shape: whether the community or the replied event exist is a job for the
// server, which has the database. Stops at the first problem.
export function validateEventShape(input: unknown): Result<EventDraft> {
  if (!isRecord(input)) return fail('bad_event');

  const kind = input.kind;
  if (typeof kind !== 'number' || !ACCEPTED_KINDS.some((accepted) => accepted === kind)) {
    return fail('bad_kind');
  }

  const tags = input.tags;
  if (!isStringMatrix(tags) || tags.length > MAX_TAGS) return fail('bad_tags');

  const communityTags = tags.filter((tag) => tag[0] === COMMUNITY_TAG);
  const communityId = communityTags[0]?.[1];
  if (communityTags.length !== 1 || !communityId || !ID_PATTERN.test(communityId)) {
    return fail('missing_community');
  }

  const replyTags = tags.filter((tag) => tag[0] === REPLY_TAG);
  if (replyTags.length > 1 || (replyTags[0] && !ID_PATTERN.test(replyTags[0][1] ?? ''))) {
    return fail('bad_reply_tag');
  }

  const content = input.content;
  if (typeof content !== 'string') return fail('empty_content');

  const trimmed = content.trim();
  if (trimmed.length === 0) return fail('empty_content');
  // Spread counts characters; .length counts UTF-16 units (an emoji counts as 2).
  if ([...trimmed].length > MAX_CONTENT_CHARS) return fail('content_too_long');

  // A brand-new object: any author, id or time that came along is dropped here.
  return { ok: true, value: { kind, tags: tags.map((tag) => [...tag]), content: trimmed } };
}
