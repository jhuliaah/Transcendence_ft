import { expect, it } from 'vitest';
import { communitySearchQuery, readCommunitySearch } from './community-search';

const read = (query: string) => readCommunitySearch(new URLSearchParams(query));
const DEFAULTS = { q: '', entry: 'all', mine: 'all', sort: 'recent', page: 1 };

it('has defaults for an empty address', () => {
  expect(read('')).toEqual(DEFAULTS);
});

it('falls back to the default for anything unknown', () => {
  expect(read('entry=x&mine=y&sort=z&page=-3')).toEqual(DEFAULTS);
  expect(read('page=1.5').page).toBe(1);
  expect(read(`q=%20${'a'.repeat(200)}`).q).toHaveLength(100);
});

it('keeps the filters in the address of another page, without the defaults', () => {
  expect(communitySearchQuery(read(''), 1)).toBe('');
  expect(communitySearchQuery(read('q=horta&sort=name'), 2)).toBe('?q=horta&sort=name&page=2');
});
