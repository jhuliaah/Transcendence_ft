import { describe, expect, it, vi } from 'vitest';

vi.mock('../services/auth', () => ({ validateSession: vi.fn(), hashSessionToken: vi.fn() }));

import { isAllowedOrigin, readAllowedOrigins, readSessionToken } from './upgrade';

describe('readSessionToken', () => {
  it.each([
    [undefined, null],
    ['', null],
    ['session=abc', 'abc'],
    ['theme=dark; session=abc; other=1', 'abc'],
    ['  session = abc ', 'abc'],
    ['session=a%3Db', 'a=b'],
    ['mysession=abc', null],
    ['session=', null],
    ['session=%E0%A4%A', null],
    ['nothing here', null]
  ])('%s -> %s', (header, expected) => {
    expect(readSessionToken(header)).toBe(expected);
  });
});

describe('isAllowedOrigin', () => {
  const allowed = ['https://localhost'];

  it('accepts the site origin only', () => {
    expect(isAllowedOrigin('https://localhost', allowed)).toBe(true);
    expect(isAllowedOrigin('https://evil.example', allowed)).toBe(false);
    expect(isAllowedOrigin('http://localhost', allowed)).toBe(false);
    expect(isAllowedOrigin(undefined, allowed)).toBe(false);
  });
});

describe('readAllowedOrigins', () => {
  it('reads a comma-separated list and drops trailing slashes', () => {
    expect(
      readAllowedOrigins({ CHAT_ALLOWED_ORIGINS: 'https://localhost/, http://127.0.0.1:4173' })
    ).toEqual(['https://localhost', 'http://127.0.0.1:4173']);
  });

  it('falls back to ORIGIN', () => {
    expect(readAllowedOrigins({ ORIGIN: 'https://localhost' })).toEqual(['https://localhost']);
  });

  it('refuses to run without any origin', () => {
    expect(() => readAllowedOrigins({})).toThrow(/CHAT_ALLOWED_ORIGINS/);
  });
});
