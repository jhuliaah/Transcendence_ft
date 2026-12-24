// The numbers behind the bars of a voting. Turnout (quorum) and choice (Yes or No) are kept
// apart on purpose: reaching the quorum only makes the result count, it does not approve.

export type VotingCounts = {
  eligible: number;
  yes: number;
  no: number;
  // Smallest number of votes that satisfies the quorum of the rules of this voting.
  requiredVotes: number;
};

export type VotingProgressData = {
  votes: number;
  // Turnout against the quorum, never above 100.
  quorumPercent: number;
  quorumReached: boolean;
  missingForQuorum: number;
  // Shares of the votes cast; both 0 when nobody voted.
  yesPercent: number;
  noPercent: number;
};

function percent(part: number, total: number, round = Math.round): number {
  return total > 0 ? Math.min(100, Math.max(0, round((part / total) * 100))) : 0;
}

export function votingProgress({
  eligible,
  yes,
  no,
  requiredVotes
}: VotingCounts): VotingProgressData {
  const votes = Math.min(yes + no, eligible);
  const yesPercent = percent(yes, yes + no);

  return {
    votes,
    // Rounded down, so the bar is only full when the quorum is reached.
    quorumPercent: percent(votes, requiredVotes, Math.floor),
    quorumReached: requiredVotes > 0 && votes >= requiredVotes,
    missingForQuorum: Math.max(0, requiredVotes - votes),
    yesPercent,
    // The two shares always add up to 100 when there are votes.
    noPercent: yes + no > 0 ? 100 - yesPercent : 0
  };
}
