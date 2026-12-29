import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listPublicCommunities, listChatConversations, getPendingVote } = vi.hoisted(() => ({
  listPublicCommunities: vi.fn(),
  listChatConversations: vi.fn(),
  getPendingVote: vi.fn()
}));

vi.mock('../lib/server/services/community-listing', () => ({ listPublicCommunities }));
vi.mock('../lib/server/services/chat-overview', () => ({ listChatConversations }));
vi.mock('../lib/server/services/vote-previews', () => ({ getPendingVote }));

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
  getPendingVote.mockResolvedValue(null);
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
    expect(getPendingVote).not.toHaveBeenCalled();
  });

  it('brings the voting that waits for the person', async () => {
    const pending = { vote: { proposalId: 'p-1', title: 'Horta nova' }, waiting: 2 };
    getPendingVote.mockResolvedValue(pending);

    expect(await run({ id: 'u-1', name: 'Ana' })).toMatchObject({ pendingVote: pending });
    expect(getPendingVote).toHaveBeenCalledWith('u-1');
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
