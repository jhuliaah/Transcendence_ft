import { describe, expect, it } from 'vitest';
import { MAX_CONTENT_CHARS, MAX_TAGS } from './limits';
import { findTagValue, validateEventShape } from './validate';

const COMMUNITY = 'ckcommunity0000000000000001';
const EVENT = 'ckevent000000000000000000001';

function draft(overrides: Record<string, unknown> = {}) {
  return { kind: 1, tags: [['h', COMMUNITY]], content: 'oi', ...overrides };
}

describe('validateEventShape', () => {
  it('accepts a valid event and drops what the client does not decide', () => {
    const result = validateEventShape(
      draft({ content: '  oi  ', authorId: 'hacker', id: 'x', createdAt: 'ontem' })
    );

    expect(result).toEqual({
      ok: true,
      value: { kind: 1, tags: [['h', COMMUNITY]], content: 'oi' }
    });
  });

  it('accepts a reply with a valid e tag', () => {
    const result = validateEventShape(
      draft({
        tags: [
          ['h', COMMUNITY],
          ['e', EVENT]
        ]
      })
    );
    expect(result.ok).toBe(true);
  });

  it('accepts content at the limit, counting emoji as one character', () => {
    expect(validateEventShape(draft({ content: '😀'.repeat(MAX_CONTENT_CHARS) })).ok).toBe(true);
  });

  it.each([
    ['a string', 'oi', 'bad_event'],
    ['null', null, 'bad_event'],
    ['an array', [], 'bad_event'],
    ['a text kind', draft({ kind: '1' }), 'bad_kind'],
    ['an unknown kind', draft({ kind: 7 }), 'bad_kind'],
    ['tags that are not a list', draft({ tags: 'h' }), 'bad_tags'],
    ['a tag with a number', draft({ tags: [['h', 123]] }), 'bad_tags'],
    [
      'too many tags',
      draft({ tags: [['h', COMMUNITY], ...Array.from({ length: MAX_TAGS }, () => ['t', 'x'])] }),
      'bad_tags'
    ],
    ['no community', draft({ tags: [] }), 'missing_community'],
    ['an invalid community', draft({ tags: [['h', 'DROP TABLE']] }), 'missing_community'],
    [
      'two communities',
      draft({
        tags: [
          ['h', COMMUNITY],
          ['h', COMMUNITY]
        ]
      }),
      'missing_community'
    ],
    ['an e tag without value', draft({ tags: [['h', COMMUNITY], ['e']] }), 'bad_reply_tag'],
    [
      'two e tags',
      draft({
        tags: [
          ['h', COMMUNITY],
          ['e', EVENT],
          ['e', EVENT]
        ]
      }),
      'bad_reply_tag'
    ],
    ['numeric content', draft({ content: 5 }), 'empty_content'],
    ['blank content', draft({ content: '   ' }), 'empty_content'],
    ['content too long', draft({ content: 'a'.repeat(MAX_CONTENT_CHARS + 1) }), 'content_too_long']
  ])('rejects %s', (_name, input, code) => {
    expect(validateEventShape(input)).toEqual({ ok: false, error: code });
  });
});

describe('findTagValue', () => {
  it('returns the value of the first tag with that name', () => {
    expect(
      findTagValue(
        [
          ['h', 'a'],
          ['h', 'b']
        ],
        'h'
      )
    ).toBe('a');
    expect(findTagValue([['h', 'a']], 'e')).toBeUndefined();
  });
});
