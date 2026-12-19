import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listPublicCommunities, listChatConversations } = vi.hoisted(() => ({
  listPublicCommunities: vi.fn(),
  listChatConversations: vi.fn()
}));

vi.mock('../lib/server/services/community-listing', () => ({ listPublicCommunities }));
vi.mock('../lib/server/services/chat-overview', () => ({ listChatConversations }));

import { load } from './+page.server';

function run(user: { id: string; name: string | null } | null, search = '') {
  const event = { locals: { user }, url: new URL(`http://localhost/${search}`) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

function item(id: string, status = 'NONE') {
  return { id, participation: { status } };
}

beforeEach(() => {
  vi.clearAllMocks();
  listPublicCommunities.mockResolvedValue([]);
  listChatConversations.mockResolvedValue([]);
});

describe('home load', () => {
  it('sends users without a name to complete their profile', async () => {
    await expect(run({ id: 'u-1', name: null })).rejects.toMatchObject({
      status: 303,
      location: '/completar-perfil'
    });
  });

  it('searches public communities by the trimmed text, without loading chats for visitors', async () => {
    await run(null, '?q=%20horta%20');

    expect(listPublicCommunities).toHaveBeenCalledWith(null, 'horta');
    expect(listChatConversations).not.toHaveBeenCalled();
  });

  it('leaves out the communities the person already takes part in', async () => {
    listPublicCommunities.mockResolvedValue([item('mine', 'MEMBER'), item('other')]);

    expect(await run({ id: 'u-1', name: 'Ana' })).toMatchObject({ communities: [{ id: 'other' }] });
    expect(listChatConversations).toHaveBeenCalledWith('u-1');
  });

  it('shows nine communities and says there are more', async () => {
    listPublicCommunities.mockResolvedValue(Array.from({ length: 10 }, (_, i) => item(`c${i}`)));

    const data = (await run(null)) as { communities: unknown[]; hasMore: boolean };

    expect(data.communities).toHaveLength(9);
    expect(data.hasMore).toBe(true);
  });
});
