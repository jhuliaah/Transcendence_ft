import { z } from 'zod';

export const PAGE_SIZE = 10;
export const MAX_QUERY_LENGTH = 100;

// The search lives in the address, so anyone can edit it. An unknown value falls back to the
// default instead of showing an error page.
export const communitySearchSchema = z.object({
  q: z
    .string()
    .catch('')
    .transform((value) => value.trim().slice(0, MAX_QUERY_LENGTH)),
  entry: z.enum(['all', 'open', 'approval']).catch('all'),
  mine: z.enum(['all', 'member', 'other']).catch('all'),
  sort: z.enum(['recent', 'name', 'members']).catch('recent'),
  page: z.coerce.number().int().min(1).catch(1)
});

export type CommunitySearch = z.infer<typeof communitySearchSchema>;

export function readCommunitySearch(params: URLSearchParams): CommunitySearch {
  return communitySearchSchema.parse(Object.fromEntries(params));
}

// The address of one page of the same search, without the parameters left at their default.
export function communitySearchQuery(search: CommunitySearch, page: number): string {
  const params = new URLSearchParams();

  if (search.q) params.set('q', search.q);
  if (search.entry !== 'all') params.set('entry', search.entry);
  if (search.mine !== 'all') params.set('mine', search.mine);
  if (search.sort !== 'recent') params.set('sort', search.sort);
  if (page > 1) params.set('page', String(page));

  const text = params.toString();
  return text ? `?${text}` : '';
}
