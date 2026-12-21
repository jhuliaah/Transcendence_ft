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
  const valid = { title: 'Horta', description: 'Plantar juntos', communityShare: 0 };
  const tasks = [{ percent: 60 }, { percent: 40 }];

  it('accepts a valid project with tasks adding up to 100%', () => {
    expect(getSubmissionProblems(valid, tasks)).toEqual([]);
  });

  it('reports a blank title and a blank description', () => {
    const problems = getSubmissionProblems({ ...valid, title: '   ', description: '' }, tasks);

    expect(problems).toHaveLength(2);
    expect(problems).toContain('Informe o título do projeto.');
    expect(problems).toContain('Informe a descrição do projeto.');
  });

  it('reports values above the limits', () => {
    expect(
      getSubmissionProblems({ ...valid, title: 'a'.repeat(101), description: 'ok' }, tasks).join(
        ' '
      )
    ).toContain('título');
    expect(
      getSubmissionProblems({ ...valid, title: 'ok', description: 'a'.repeat(2001) }, tasks).join(
        ' '
      )
    ).toContain('descrição');
  });

  it('refuses a project without tasks', () => {
    expect(getSubmissionProblems(valid, [])).toEqual(['Adicione pelo menos uma tarefa.']);
  });

  it.each([[[{ percent: 99 }]], [[{ percent: 60 }, { percent: 41 }]]])(
    'refuses percentages that do not add up to 100',
    (invalid) => {
      expect(getSubmissionProblems(valid, invalid).join(' ')).toContain('precisam somar 100%');
    }
  );

  it('counts the community share in the 100%', () => {
    expect(getSubmissionProblems({ ...valid, communityShare: 15 }, [{ percent: 85 }])).toEqual([]);
    expect(
      getSubmissionProblems({ ...valid, communityShare: 15 }, [{ percent: 100 }]).join(' ')
    ).toContain('precisam somar 100%');
  });

  it('refuses a community share below the minimum of the community rules', () => {
    expect(
      getSubmissionProblems({ ...valid, communityShare: 5 }, [{ percent: 95 }], 10).join(' ')
    ).toContain('parte da comunidade precisa ser de pelo menos 10%');
    expect(getSubmissionProblems({ ...valid, communityShare: 10 }, [{ percent: 90 }], 10)).toEqual(
      []
    );
  });

  it('reports the field problems and the task problems together', () => {
    expect(getSubmissionProblems({ ...valid, title: '', description: 'ok' }, [])).toHaveLength(2);
  });
});
