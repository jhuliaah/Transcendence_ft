import { describe, expect, it } from 'vitest';

import { communityShareSchema, projectTaskSchema } from './project-task';

const valid = {
  title: 'Backend',
  description: 'API e banco de dados',
  stack: 'Node, PostgreSQL',
  capacity: '3',
  percent: '40'
};

function errorsOf(input: Record<string, unknown>) {
  const result = projectTaskSchema.safeParse(input);
  return (result.success ? {} : result.error.flatten().fieldErrors) as Record<
    string,
    string[] | undefined
  >;
}

describe('projectTaskSchema', () => {
  it('parses a valid form and converts the numbers', () => {
    expect(projectTaskSchema.parse(valid)).toEqual({
      title: 'Backend',
      description: 'API e banco de dados',
      stack: 'Node, PostgreSQL',
      capacity: 3,
      percent: 40
    });
  });

  it('trims the text fields', () => {
    const parsed = projectTaskSchema.parse({ ...valid, title: '  Backend  ', stack: ' Node ' });

    expect(parsed.title).toBe('Backend');
    expect(parsed.stack).toBe('Node');
  });

  it.each(['title', 'description', 'stack'])('requires %s', (field) => {
    expect(errorsOf({ ...valid, [field]: '   ' })[field]).toBeDefined();
    expect(errorsOf({ ...valid, [field]: undefined })[field]).toBeDefined();
  });

  it('limits the length of the text fields', () => {
    expect(errorsOf({ ...valid, title: 'a'.repeat(101) }).title).toBeDefined();
    expect(errorsOf({ ...valid, description: 'a'.repeat(1001) }).description).toBeDefined();
    expect(errorsOf({ ...valid, stack: 'a'.repeat(201) }).stack).toBeDefined();
    expect(errorsOf({ ...valid, title: 'a'.repeat(100) })).toEqual({});
  });

  describe('capacity', () => {
    it.each(['1', '1000'])('accepts %s', (capacity) => {
      expect(errorsOf({ ...valid, capacity })).toEqual({});
    });

    it.each(['0', '-1', '1001', '1.5', '2,5', 'abc', '', ' ', '1e2', '+3'])(
      'refuses %j',
      (capacity) => {
        expect(errorsOf({ ...valid, capacity }).capacity).toBeDefined();
      }
    );
  });

  describe('percent', () => {
    it.each(['1', '50', '100'])('accepts %s', (percent) => {
      expect(errorsOf({ ...valid, percent })).toEqual({});
    });

    it.each(['0', '-5', '101', '33.3', '10%', 'abc', ''])('refuses %j', (percent) => {
      expect(errorsOf({ ...valid, percent }).percent).toBeDefined();
    });
  });
});

describe('messages', () => {
  it('are in Portuguese, also for a missing field', () => {
    expect(errorsOf({ ...valid, title: null }).title).toEqual(['Informe o título da tarefa.']);
    expect(errorsOf({ ...valid, stack: 'a'.repeat(201) }).stack).toEqual([
      'A stack pode ter no máximo 200 caracteres.'
    ]);
    expect(errorsOf({ ...valid, percent: '101' }).percent).toEqual(['Percentual: o máximo é 100.']);
    expect(errorsOf({ ...valid, capacity: '1.5' }).capacity).toEqual([
      'Capacidade: use um número inteiro.'
    ]);
  });
});

describe('communityShareSchema', () => {
  it.each([
    ['0', 0],
    ['15', 15],
    [' 100 ', 100]
  ])('accepts %j', (value, expected) => {
    expect(communityShareSchema.parse({ communityShare: value })).toEqual({
      communityShare: expected
    });
  });

  it.each(['', '-1', '101', '1.5', '1e2', 'abc'])('refuses %j', (value) => {
    expect(communityShareSchema.safeParse({ communityShare: value }).success).toBe(false);
  });
});
