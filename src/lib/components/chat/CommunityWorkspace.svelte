<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { onDestroy, onMount } from 'svelte';
  import { invalidate } from '$app/navigation';
  import { ChatStore } from '#lib/chat/chat-store.svelte.ts';
  import type { ChatConversation } from '#lib/chat/types.ts';
  import type { CommunityDetails } from '#lib/types/community.ts';
  import { GOVERNANCE_KINDS } from '#lib/governance/events.ts';
  import { refreshDelay } from '#lib/voting/deadline.ts';
  import type { ProposalView } from '#lib/voting/view.ts';
  import ChatSidebar from './ChatSidebar.svelte';
  import CommunityChat from './CommunityChat.svelte';
  import CommunityInfoPanel from './CommunityInfoPanel.svelte';
  import type { Ruleset } from '#lib/governance/ruleset.ts';

  interface Props {
    community: CommunityDetails;
    userId: string;
    memberNames: Record<string, string>;
    conversations: ChatConversation[];
    canConfigure: boolean;
    canManageJoinRequests: boolean;
    requests: ComponentProps<typeof CommunityInfoPanel>['requests'];
    myDrafts: CommunityDraft[];
    proposals: ProposalView[];
    rules: Ruleset | null;
    members: ComponentProps<typeof CommunityInfoPanel>['members'];
  }

  let {
    community,
    userId,
    memberNames,
    conversations,
    canConfigure,
    canManageJoinRequests,
    requests,
    myDrafts,
    proposals,
    rules,
    members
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
    // Only messages: proposals, votes and results are not text to preview.
    const last = chat.events.findLast((event) => event.kind === 1);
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

  // A proposal, a vote or a result arrived: the counts on the cards come from the server.
  let governanceSeen = 0;
  $effect(() => {
    const count = chat.events.filter((event) => GOVERNANCE_KINDS.includes(event.kind)).length;

    if (count !== governanceSeen) {
      governanceSeen = count;
      void invalidate('chat:votes');
    }
  });

  // The history sent after a reconnection does not carry the votes, so whatever was cast while
  // the connection was down only comes from the server.
  $effect(() => {
    if (chat.historyLoads > 1) void invalidate('chat:votes');
  });

  // Nothing is broadcast when a deadline passes: the voting closes when someone loads it. The
  // open page asks at that moment, so the card does not keep offering a vote that is over.
  // Runs again with every new answer of the server, which sets the next wait.
  $effect(() => {
    const delay = refreshDelay(proposals, Date.now());
    if (delay === null) return;

    const timer = setTimeout(() => void invalidate('chat:votes'), delay);
    return () => clearTimeout(timer);
  });

  onMount(() => chat.connectChat());
  onDestroy(() => chat.disconnectChat());
</script>

<div class="flex h-full overflow-hidden bg-white">
  <div class="hidden w-[300px] shrink-0 md:flex">
    <ChatSidebar conversations={liveConversations} activeId={community.id} {userId} />
  </div>

  <CommunityChat
    {chat}
    community={{ id: community.id, name: community.name, memberCount: community.memberCount }}
    {userId}
    {memberNames}
    {myDrafts}
    {proposals}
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
    <CommunityInfoPanel
      {community}
      {canConfigure}
      {canManageJoinRequests}
      {requests}
      {rules}
      {members}
      onClose={closeInfo}
    />
  </div>
</div>
