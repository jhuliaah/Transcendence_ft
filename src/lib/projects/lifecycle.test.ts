import { describe, expect, it } from 'vitest';

import {
  PROJECT_STATUSES,
  canTransition,
  getSubmissionProblems,
  isEditable,
  type ProjectStatus
} from './lifecycle';

describe('canTransition', () => {
  const allowed: Array<[ProjectStatus, ProjectStatus]> = [
    ['DRAFT', 'VOTING'],
    ['VOTING', 'APPROVED'],
    ['VOTING', 'REJECTED'],
    ['VOTING', 'EXPIRED'],
    ['APPROVED', 'EXECUTION']
  ];

  it.each(allowed)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it('allows nothing else', () => {
    const all = PROJECT_STATUSES.flatMap((from) =>
      PROJECT_STATUSES.map((to) => [from, to] as const)
    );
    const forbidden = all.filter(([from, to]) => !allowed.some(([a, b]) => a === from && b === to));

    expect(forbidden).toHaveLength(PROJECT_STATUSES.length ** 2 - allowed.length);
    for (const [from, to] of forbidden) {
      expect(canTransition(from, to), `${from} -> ${to}`).toBe(false);
    }
  });

  it('never starts the execution without approval', () => {
    expect(canTransition('DRAFT', 'EXECUTION')).toBe(false);
    expect(canTransition('VOTING', 'EXECUTION')).toBe(false);
    expect(canTransition('REJECTED', 'EXECUTION')).toBe(false);
  });

  it('does not let a rejected project be submitted again', () => {
    expect(canTransition('REJECTED', 'DRAFT')).toBe(false);
    expect(canTransition('REJECTED', 'VOTING')).toBe(false);
  });
});

describe('isEditable', () => {
  it('only drafts are editable', () => {
    expect(PROJECT_STATUSES.filter(isEditable)).toEqual(['DRAFT']);
  });
});

describe('getSubmissionProblems', () => {
  it('accepts a valid project', () => {
    expect(getSubmissionProblems({ title: 'Horta', description: 'Plantar juntos' })).toEqual([]);
  });

  it('reports a blank title and a blank description', () => {
    const problems = getSubmissionProblems({ title: '   ', description: '' });

    expect(problems).toHaveLength(2);
    expect(problems.join(' ')).toContain('title');
    expect(problems.join(' ')).toContain('description');
  });

  it('reports values above the limits', () => {
    expect(
      getSubmissionProblems({ title: 'a'.repeat(101), description: 'ok' }).join(' ')
    ).toContain('title');
    expect(
      getSubmissionProblems({ title: 'ok', description: 'a'.repeat(2001) }).join(' ')
    ).toContain('description');
  });
});
