import { describe, expect, it } from 'vitest';
import { PROJECT_COLUMNS, parseImport } from './import';

const task = { title: 'T', description: 'D', stack: 'S', capacity: 2, percent: 40 };
const json = (...projects: unknown[]) => parseImport(JSON.stringify({ projects }), 'json');
const csv = (...lines: string[]) =>
  parseImport([PROJECT_COLUMNS.join(','), ...lines].join('\n'), 'csv');

describe('parseImport', () => {
  it('reads projects and tasks from JSON', () => {
    expect(json({ title: ' P ', description: 'D', communityShare: 60, tasks: [task] })).toEqual({
      ok: true,
      projects: [{ title: 'P', description: 'D', communityShare: 60, tasks: [task] }]
    });
  });

  it('groups the CSV rows of the same project', () => {
    const result = csv('P,D,60,T1,d,s,1,20', 'P,D,60,T2,d,s,1,20', 'Q,D,,,,,,');

    expect(result).toMatchObject({
      ok: true,
      projects: [
        { title: 'P', tasks: [{ title: 'T1' }, { title: 'T2' }] },
        { title: 'Q', communityShare: 0, tasks: [] }
      ]
    });
  });

  it('refuses the whole file and says where each problem is', () => {
    const result = csv('P,D,60,T1,d,s,1,20', 'P,D,60,T2,d,s,muitos,20', ',D,,,,,,');

    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual([
      expect.stringMatching(/^Linha 3: Capacidade/),
      expect.stringMatching(/^Linha 4: Informe o título/)
    ]);
  });

  it.each([
    ['nada', 'json'],
    ['{}', 'json'],
    ['{"projects":[]}', 'json'],
    [JSON.stringify({ projects: Array(51).fill({ title: 'a', description: 'b' }) }), 'json'],
    ['title\nx', 'csv'],
    ['', 'csv']
  ] as const)('refuses %s', (text, format) => {
    expect(parseImport(text, format).ok).toBe(false);
  });
});
