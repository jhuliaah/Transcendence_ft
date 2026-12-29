// A voting shown outside the chat: on the home page (waiting for the person's vote) and on the
// public page of a community. Plain data, so the server can send it to the browser.
export type VotePreview = {
  proposalId: string;
  communityId: string;
  communityName: string;
  title: string;
  description: string;
  closesAt: Date;
  votes: number;
  eligible: number;
};
