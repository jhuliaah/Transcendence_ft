<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { onDestroy, onMount } from 'svelte';
  import { ChatStore } from '#lib/chat/chat-store.svelte.ts';
  import type { ChatConversation } from '#lib/chat/types.ts';
  import type { CommunityDetails } from '#lib/types/community.ts';
  import ChatSidebar from './ChatSidebar.svelte';
  import CommunityChat from './CommunityChat.svelte';
  import CommunityInfoPanel from './CommunityInfoPanel.svelte';

  interface Props {
    community: CommunityDetails;
    userId: string;
    memberNames: Record<string, string>;
    conversations: ChatConversation[];
    canConfigure: boolean;
    canManageJoinRequests: boolean;
    requests: ComponentProps<typeof CommunityInfoPanel>['requests'];
    myDrafts: CommunityDraft[];
  }

  let {
    community,
    userId,
    memberNames,
    conversations,
    canConfigure,
    canManageJoinRequests,
    requests,
    myDrafts
  }: Props = $props();

  // The page remounts this component per community ({#key}), so reading the props once is fine.
  // svelte-ignore state_referenced_locally
  const chat = new ChatStore(community.id, userId);

  // Like WhatsApp Web: the community data opens on request, as a third column on large screens
  // and over the chat on smaller ones. It starts open only when there are join requests to answer.
  // svelte-ignore state_referenced_locally
  let desktopInfo = $state(canManageJoinRequests && requests.length > 0);
  let mobileInfo = $state(false);
  const infoOpen = $derived(desktopInfo || mobileInfo);

  function isWide(): boolean {
    return window.matchMedia('(min-width: 1024px)').matches;
  }

  function toggleInfo() {
    if (isWide()) desktopInfo = !desktopInfo;
    else mobileInfo = !mobileInfo;
  }

  function closeInfo() {
    if (isWide()) desktopInfo = false;
    else mobileInfo = false;
  }

  // The list shows the newest message of this chat as soon as it arrives.
  const liveConversations = $derived.by(() => {
    const last = chat.events.at(-1);
    if (!last) return conversations;

    return conversations.map((conversation) =>
      conversation.id === community.id
        ? {
            ...conversation,
            lastMessage: {
              content: last.content,
              createdAt: new Date(last.createdAt),
              authorId: last.authorId,
              authorName: memberNames[last.authorId] ?? null
            }
          }
        : conversation
    );
  });

  type CommunityDraft = {
    id: string;
    title: string;
    updatedAt: Date;
  };

  onMount(() => chat.connectChat());
  onDestroy(() => chat.disconnectChat());
</script>

<div class="flex h-[calc(100dvh-64px)] min-h-[480px] overflow-hidden bg-white">
  <div class="hidden w-[320px] shrink-0 md:flex lg:w-[360px]">
    <ChatSidebar conversations={liveConversations} activeId={community.id} {userId} />
  </div>

  <CommunityChat
    {chat}
    community={{ id: community.id, name: community.name, memberCount: community.memberCount }}
    {userId}
    {memberNames}
    {myDrafts}
    {canConfigure}
    {infoOpen}
    onToggleInfo={toggleInfo}
  />

  <div
    class={[
      'w-full lg:w-[340px] lg:shrink-0',
      mobileInfo ? 'fixed inset-0 z-30 flex' : 'hidden',
      desktopInfo ? 'lg:static lg:z-auto lg:flex' : 'lg:hidden'
    ]}
  >
    <CommunityInfoPanel {community} {canManageJoinRequests} {requests} onClose={closeInfo} />
  </div>
</div>
