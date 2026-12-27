import { describe, expect, it } from 'vitest';
import { PROJECT_COLUMNS, parseImport } from './import';

const task = { title: 'T', description: 'D', stack: 'S', capacity: 2, percent: 40 };
const json = (...projects: unknown[]) => parseImport(JSON.stringify({ projects }), 'json');

const csv = (...lines: string[]) =>
  parseImport([PROJECT_COLUMNS.join(','), ...lines].join('\n'), 'csv');

const csvWithProjectId = (...lines: string[]) =>
  parseImport([[...PROJECT_COLUMNS, 'projectId'].join(','), ...lines].join('\n'), 'csv');

const projectRow = (
  title: string,
  description: string,
  share: number,
  taskTitle: string,
  projectId: string
) =>
  [
    title,
    description,
    String(share),
    taskTitle,
    taskTitle ? 'Descrição da tarefa' : '',
    taskTitle ? 'Stack' : '',
    taskTitle ? '2' : '',
    taskTitle ? '20' : '',
    projectId
  ].join(',');

describe('parseImport', () => {
  it('reads projects and tasks from JSON', () => {
    expect(json({ title: ' P ', description: 'D', communityShare: 60, tasks: [task] })).toEqual({
      ok: true,
      projects: [{ title: 'P', description: 'D', communityShare: 60, tasks: [task] }]
    });
  });

  it('reads and validates projects and tasks from XML', () => {
    expect(
      parseImport(
        `<?xml version="1.0" encoding="UTF-8"?>
          <arenium><projects><project>
            <title>P</title><description>D</description><communityShare>60</communityShare>
            <tasks><task><title>T</title><description>Desc</description><stack>S</stack><capacity>2</capacity><percent>20</percent></task></tasks>
          </project></projects></arenium>`,
        'xml'
      )
    ).toEqual({
      ok: true,
      projects: [
        {
          title: 'P',
          description: 'D',
          communityShare: 60,
          tasks: [{ title: 'T', description: 'Desc', stack: 'S', capacity: 2, percent: 20 }]
        }
      ]
    });

    expect(
      parseImport(
        '<arenium><projects><project><title></title><description>D</description><communityShare>60</communityShare><tasks/></project></projects></arenium>',
        'xml'
      )
    ).toMatchObject({ ok: false });
  });

  it('refuses XML entities and files without a projects list', () => {
    expect(
      parseImport('<!DOCTYPE arenium [<!ENTITY x "D">]><arenium><projects/></arenium>', 'xml')
    ).toMatchObject({ ok: false });
    expect(
      parseImport('<arenium><profile><name>A</name></profile></arenium>', 'xml')
    ).toMatchObject({
      ok: false
    });
  });

  it('groups the CSV rows of the same project in legacy files without projectId', () => {
    const result = csv('P,D,60,T1,d,s,1,20', 'P,D,60,T2,d,s,1,20', 'Q,D,,,,,,');

    expect(result).toMatchObject({
      ok: true,
      projects: [
        { title: 'P', tasks: [{ title: 'T1' }, { title: 'T2' }] },
        { title: 'Q', communityShare: 0, tasks: [] }
      ]
    });
  });

  it('keeps distinct projects with the same title and description when their IDs differ', () => {
    const result = csvWithProjectId(
      projectRow('P', 'D', 60, 'T1', 'project-1'),
      projectRow('P', 'D', 60, 'T2', 'project-2')
    );

    expect(result).toMatchObject({
      ok: true,
      projects: [
        { title: 'P', description: 'D', tasks: [{ title: 'T1' }] },
        { title: 'P', description: 'D', tasks: [{ title: 'T2' }] }
      ]
    });
  });

  it('groups rows with the same project ID into one project', () => {
    const result = csvWithProjectId(
      projectRow('P', 'D', 60, 'T1', 'project-1'),
      projectRow('P', 'D', 60, 'T2', 'project-1')
    );

    expect(result).toMatchObject({
      ok: true,
      projects: [{ title: 'P', tasks: [{ title: 'T1' }, { title: 'T2' }] }]
    });
  });

  it('refuses rows with the same project ID but inconsistent project data', () => {
    const result = csvWithProjectId(
      projectRow('P', 'D', 60, 'T1', 'project-1'),
      projectRow('Outro título', 'D', 60, 'T2', 'project-1')
    );

    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.errors[0]).toMatch(/Linha 3:.*mesmo projectId/);
  });

  it('requires a project ID when the column is present', () => {
    const result = csvWithProjectId(projectRow('P', 'D', 60, 'T1', ''));

    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.errors[0]).toMatch(/projectId/);
  });

  it('refuses duplicate CSV headers', () => {
    const result = parseImport(
      [...PROJECT_COLUMNS, 'projectTitle'].join(',') + '\n' + 'P,D,60,T,d,s,1,20,P',
      'csv'
    );

    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.errors[0]).toMatch(/colunas duplicadas/);
  });

  it('refuses blank CSV headers', () => {
    const result = parseImport(
      ['projectTitle', '', ...PROJECT_COLUMNS.slice(1)].join(',') + '\n' + 'P,,D,60,T,d,s,1,20',
      'csv'
    );

    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.errors[0]).toMatch(/coluna sem nome/);
  });

  it('refuses rows with fewer columns than the header', () => {
    const result = csv('P,D,60,T,d,s,1');

    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.errors[0]).toMatch(/Linha 2:.*cabeçalho contém 8/);
  });

  it('refuses rows with more columns than the header', () => {
    const result = csv('P,D,60,T,d,s,1,20,extra');

    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.errors[0]).toMatch(/Linha 2:.*cabeçalho contém 8/);
  });

  it('refuses the whole file and says where each validation problem is', () => {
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
