import { describe, expect, it } from 'vitest';
import { projectSchema } from './project';

const valid = { title: 'Projeto', description: 'Descrição do projeto.' };

describe('projectSchema', () => {
  it('accepts valid data and trims both fields', () => {
    const result = projectSchema.safeParse({ title: '  Projeto  ', description: '  Texto.  ' });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data).toEqual({ title: 'Projeto', description: 'Texto.' });
    }
  });

  it('accepts the title with exactly 100 characters and refuses 101', () => {
    expect(projectSchema.safeParse({ ...valid, title: 'a'.repeat(100) }).success).toBe(true);
    expect(projectSchema.safeParse({ ...valid, title: 'a'.repeat(101) }).success).toBe(false);
  });

  it('accepts the description with exactly 2000 characters and refuses 2001', () => {
    expect(projectSchema.safeParse({ ...valid, description: 'a'.repeat(2000) }).success).toBe(true);
    expect(projectSchema.safeParse({ ...valid, description: 'a'.repeat(2001) }).success).toBe(
      false
    );
  });

  it('refuses a missing, empty or blank title and description', () => {
    for (const field of ['title', 'description'] as const) {
      for (const value of [undefined, '', '   ']) {
        expect(projectSchema.safeParse({ ...valid, [field]: value }).success).toBe(false);
      }
    }
  });

  it('refuses values that are not text', () => {
    expect(projectSchema.safeParse({ ...valid, title: 123 }).success).toBe(false);
    expect(projectSchema.safeParse({ ...valid, description: null }).success).toBe(false);
  });

  it('answers in Portuguese', () => {
    const result = projectSchema.safeParse({ title: '', description: '' });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toEqual([
        'Informe o título do projeto.',
        'Informe a descrição do projeto.'
      ]);
    }
  });
});
