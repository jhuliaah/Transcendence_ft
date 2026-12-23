// What the page knows about each voting. Plain data, so the server can send it to the browser.

export type ProposalVoteView = {
  userId: string;
  choice: 'YES' | 'NO';
  objection: 'CHANGE' | 'VETO' | null;
  comment: string | null;
};

// What the conversation shows about each voting. `eventId` is the 4110 event, which is what
// the card in the conversation is drawn from.
export type ProposalView = {
  proposalId: string;
  eventId: string;
  projectId: string | null;
  // The stored content of the 4110 event, so the card does not depend on the chat history
  // (which only holds the last messages).
  content: string;
  // Who proposed it: the author of the 4110 event.
  authorId: string;
  status: 'OPEN' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  closesAt: Date;
  closedAt: Date | null;
  eligible: number;
  yes: number;
  no: number;
  requiredVotes: number;
  // The person may vote in this voting (was on the frozen list).
  canVote: boolean;
  myVote: ProposalVoteView | null;
  // Votes are open: everybody sees who voted what, and why.
  votes: ProposalVoteView[];
};
