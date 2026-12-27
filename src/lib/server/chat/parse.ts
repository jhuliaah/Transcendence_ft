import type { RawData } from 'ws';
import { MAX_RAW_MESSAGE_BYTES } from '../../chat/limits';
import type { ClientMessage, ErrorCode, Result } from '../../chat/types';
import { ID_PATTERN, validateEventShape } from '../../chat/validate';

export type ParseError = { code: ErrorCode; ref?: string };

const MAX_REF_LENGTH = 64;

function byteLength(data: RawData): number {
  if (Array.isArray(data)) return data.reduce((total, chunk) => total + chunk.length, 0);
  return data instanceof ArrayBuffer ? data.byteLength : data.length;
}

function toText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data).toString('utf8');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(code: ErrorCode, ref?: string): Result<ClientMessage, ParseError> {
  return { ok: false, error: ref === undefined ? { code } : { code, ref } };
}

// Turns a raw frame into a typed ClientMessage, or says why it cannot. Touches neither the
// database nor the network.
export function parseClientMessage(
  data: RawData,
  isBinary: boolean
): Result<ClientMessage, ParseError> {
  if (isBinary) return fail('binary_not_allowed');

  // Checked before reading: a huge frame is never parsed.
  if (byteLength(data) > MAX_RAW_MESSAGE_BYTES) return fail('too_large');

  let message: unknown;

  try {
    message = JSON.parse(toText(data));
  } catch {
    return fail('not_json');
  }

  if (!isRecord(message)) return fail('unknown_type');

  if (message.type === 'presence') return { ok: true, value: { type: 'presence' } };

  if (message.type === 'join') {
    const communityId = message.communityId;

    if (typeof communityId !== 'string' || !ID_PATTERN.test(communityId)) {
      return fail('bad_community');
    }

    return { ok: true, value: { type: 'join', communityId } };
  }

  if (message.type === 'event') {
    const ref =
      typeof message.ref === 'string' && message.ref.length <= MAX_REF_LENGTH
        ? message.ref
        : undefined;

    const draft = validateEventShape(message.event);

    if (!draft.ok) return fail(draft.error, ref);

    return {
      ok: true,
      value:
        ref === undefined
          ? { type: 'event', event: draft.value }
          : { type: 'event', event: draft.value, ref }
    };
  }

  return fail('unknown_type');
}
