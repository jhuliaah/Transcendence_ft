import { describe, expect, it } from 'vitest';
import { MAX_RAW_MESSAGE_BYTES } from '../../chat/limits';
import { parseClientMessage } from './parse';

const COMMUNITY = 'ckcommunity0000000000000001';

function frame(value: unknown): Buffer {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value));
}

const event = { kind: 1, tags: [['h', COMMUNITY]], content: 'oi' };

describe('parseClientMessage', () => {
  it('reads a join', () => {
    expect(parseClientMessage(frame({ type: 'join', communityId: COMMUNITY }), false)).toEqual({
      ok: true,
      value: { type: 'join', communityId: COMMUNITY }
    });
  });

  it('reads an event with its ref and drops fields the client does not decide', () => {
    const result = parseClientMessage(
      frame({ type: 'event', ref: 'r1', event: { ...event, authorId: 'someone-else' } }),
      false
    );

    expect(result).toEqual({ ok: true, value: { type: 'event', event, ref: 'r1' } });
  });

  it('reads an event split in several chunks', () => {
    const bytes = frame({ type: 'event', event });
    const chunks = [bytes.subarray(0, 5), bytes.subarray(5)];

    expect(parseClientMessage(chunks, false).ok).toBe(true);
  });

  it('ignores a ref that is not a short text', () => {
    const result = parseClientMessage(frame({ type: 'event', ref: 42, event }), false);
    expect(result).toEqual({ ok: true, value: { type: 'event', event } });
  });

  it.each([
    ['binary', frame({ type: 'join', communityId: COMMUNITY }), true, 'binary_not_allowed'],
    ['too large', Buffer.alloc(MAX_RAW_MESSAGE_BYTES + 1, 'a'), false, 'too_large'],
    ['broken JSON', frame('{"type":'), false, 'not_json'],
    ['not an object', frame('[1, 2]'), false, 'unknown_type'],
    ['an unknown type', frame({ type: 'subscribe' }), false, 'unknown_type'],
    ['a join without community', frame({ type: 'join' }), false, 'bad_community'],
    ['a join with a bad id', frame({ type: 'join', communityId: '../x' }), false, 'bad_community']
  ])('rejects %s', (_name, data, isBinary, code) => {
    expect(parseClientMessage(data, isBinary)).toEqual({ ok: false, error: { code } });
  });

  it('returns the ref with an invalid event', () => {
    const result = parseClientMessage(
      frame({ type: 'event', ref: 'r2', event: { ...event, content: '  ' } }),
      false
    );

    expect(result).toEqual({ ok: false, error: { code: 'empty_content', ref: 'r2' } });
  });
});
