import { describe, expect, it } from 'vitest';
import { returnQuery, safeReturnPath } from './return-path';

describe('safeReturnPath', () => {
  it.each(['/communities/c-1', '/?q=horta', '/perfil'])('keeps the internal path %s', (path) => {
    expect(safeReturnPath(path)).toBe(path);
  });

  it.each([
    null,
    undefined,
    '',
    'perfil',
    'https://evil.example',
    'javascript:alert(1)',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/.//evil.example',
    '/x/..//evil.example'
  ])('sends %j to the home page', (value) => {
    expect(safeReturnPath(value)).toBe('/');
  });
});

it('carries the path as a query, and nothing for the home page', () => {
  expect(returnQuery('/communities/c-1')).toBe('?next=%2Fcommunities%2Fc-1');
  expect(returnQuery('/')).toBe('');
});
