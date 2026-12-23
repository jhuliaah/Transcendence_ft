import { describe, expect, it } from 'vitest';
import { votingProgress } from './progress';

const base = { eligible: 10, requiredVotes: 5 };

describe('votingProgress', () => {
  it('shows nothing filled when nobody voted, without dividing by zero', () => {
    expect(votingProgress({ ...base, yes: 0, no: 0 })).toEqual({
      votes: 0,
      quorumPercent: 0,
      quorumReached: false,
      missingForQuorum: 5,
      yesPercent: 0,
      noPercent: 0
    });
    expect(votingProgress({ eligible: 0, requiredVotes: 0, yes: 0, no: 0 })).toMatchObject({
      quorumPercent: 0,
      quorumReached: false
    });
  });

  it('measures the turnout against the quorum, not against everybody', () => {
    expect(votingProgress({ ...base, yes: 2, no: 1 })).toMatchObject({
      quorumPercent: 60,
      quorumReached: false,
      missingForQuorum: 2
    });
  });

  it('does not fill the quorum bar while a vote is still missing', () => {
    const progress = votingProgress({ eligible: 400, requiredVotes: 200, yes: 199, no: 0 });

    expect(progress).toMatchObject({ quorumPercent: 99, quorumReached: false });
  });

  it('reaches the quorum even when every vote is a No', () => {
    expect(votingProgress({ ...base, yes: 0, no: 5 })).toMatchObject({
      quorumReached: true,
      yesPercent: 0,
      noPercent: 100
    });
  });

  it('never goes past 100 and keeps the two shares adding up to 100', () => {
    const progress = votingProgress({ ...base, yes: 5, no: 4 });

    expect(progress.quorumPercent).toBe(100);
    expect(progress.yesPercent + progress.noPercent).toBe(100);
  });
});
