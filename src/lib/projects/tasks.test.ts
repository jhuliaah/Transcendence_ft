import { describe, expect, it } from 'vitest';

import { MAX_TASKS_PER_PROJECT, getDistributionProblems, totalPercent, totalShare } from './tasks';

const shares = (...percents: number[]) => percents.map((percent) => ({ percent }));

describe('totalPercent', () => {
  it('adds the percentages', () => {
    expect(totalPercent(shares(30, 20, 50))).toBe(100);
  });

  it('is zero without tasks', () => {
    expect(totalPercent([])).toBe(0);
  });
});

describe('totalShare', () => {
  it('adds the tasks and the community', () => {
    expect(totalShare(shares(40, 45), 15)).toBe(100);
    expect(totalShare([], 0)).toBe(0);
  });
});

describe('getDistributionProblems', () => {
  it('accepts tasks plus community adding up to exactly 100', () => {
    expect(getDistributionProblems(shares(100), 0)).toEqual([]);
    expect(getDistributionProblems(shares(33, 33), 34)).toEqual([]);
    expect(getDistributionProblems(shares(85), 15)).toEqual([]);
    expect(getDistributionProblems(shares(...Array(19).fill(5)), 5)).toEqual([]);
  });

  it('allows a community share of 0', () => {
    expect(getDistributionProblems(shares(60, 40), 0)).toEqual([]);
  });

  it('requires at least one task, even when the community has everything', () => {
    expect(getDistributionProblems([], 100)).toEqual(['tasks: add at least one task']);
  });

  it('refuses a total below 100 and says how much it is', () => {
    expect(getDistributionProblems(shares(40, 45), 14)).toEqual([
      'tasks: the tasks plus the community share must add up to 100% (currently 99%)'
    ]);
  });

  it('refuses a total above 100', () => {
    expect(getDistributionProblems(shares(50, 40), 11)).toEqual([
      'tasks: the tasks plus the community share must add up to 100% (currently 101%)'
    ]);
  });

  it('refuses a community share below the minimum of the rules', () => {
    expect(getDistributionProblems(shares(90), 10, 15)).toEqual([
      'communityShare: the community share must be at least 15% (currently 10%)'
    ]);
    expect(getDistributionProblems(shares(85), 15, 15)).toEqual([]);
  });

  it('reports every problem together', () => {
    expect(getDistributionProblems([], 5, 10)).toHaveLength(2);
  });

  it('keeps the task ceiling within what 1% per task allows', () => {
    expect(MAX_TASKS_PER_PROJECT).toBeLessThanOrEqual(100);
  });
});
