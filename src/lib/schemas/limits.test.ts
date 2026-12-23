import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './auth';
import { createCommunitySchema } from './community';
import { completeProfileSchema } from './profile';

// Each limit is tried at the value that still passes and one past it.
function email(length: number) {
  return `${'a'.repeat(length - '@x.co'.length)}@x.co`;
}

describe('limits of the e-mail', () => {
  it('accepts 254 characters and refuses 255', () => {
    for (const schema of [registerSchema, loginSchema]) {
      expect(schema.safeParse({ email: email(254), password: 'password1' }).success).toBe(true);
      expect(schema.safeParse({ email: email(255), password: 'password1' }).success).toBe(false);
    }
  });
});

describe('limits of the password', () => {
  it('on sign up: accepts 8 and 128 characters, refuses 7 and 129', () => {
    const run = (size: number) =>
      registerSchema.safeParse({ email: 'a@b.co', password: 'p'.repeat(size) }).success;

    expect([run(7), run(8), run(128), run(129)]).toEqual([false, true, true, false]);
  });

  it('on sign in: accepts 1 and 128 characters, refuses 0 and 129', () => {
    const run = (size: number) =>
      loginSchema.safeParse({ email: 'a@b.co', password: 'p'.repeat(size) }).success;

    expect([run(0), run(1), run(128), run(129)]).toEqual([false, true, true, false]);
  });

  it('keeps spaces in the password (it is not trimmed)', () => {
    const result = registerSchema.safeParse({ email: 'a@b.co', password: '  12345678  ' });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.password).toBe('  12345678  ');
    }
  });
});

describe('limits of the names', () => {
  it('accepts 1 and 100 characters and refuses 101 in every schema that has a name', () => {
    const runs = [
      (name: string) => registerSchema.safeParse({ email: 'a@b.co', password: 'password1', name }),
      (name: string) => completeProfileSchema.safeParse({ name }),
      (name: string) =>
        createCommunitySchema.safeParse({
          name,
          visibility: 'PUBLIC',
          joinPolicy: 'OPEN'
        })
    ];

    for (const run of runs) {
      expect([1, 100, 101].map((size) => run('a'.repeat(size)).success)).toEqual([
        true,
        true,
        false
      ]);
    }
  });

  it('counts characters, not bytes: 100 accented letters are accepted', () => {
    expect(completeProfileSchema.safeParse({ name: 'é'.repeat(100) }).success).toBe(true);
  });
});

describe('limits of the community description', () => {
  it('accepts 2000 characters and refuses 2001', () => {
    const run = (size: number) =>
      createCommunitySchema.safeParse({
        name: 'Comunidade',
        description: 'a'.repeat(size),
        visibility: 'PRIVATE',
        joinPolicy: 'APPROVAL'
      }).success;

    expect([run(2000), run(2001)]).toEqual([true, false]);
  });
});
