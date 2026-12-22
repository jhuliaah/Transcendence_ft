import { describe, expect, it } from 'vitest';
import { idSchema } from './id';

describe('idSchema', () => {
  it('accepts 20 to 40 lowercase letters and digits', () => {
    expect(idSchema.safeParse('a'.repeat(20)).success).toBe(true);
    expect(idSchema.safeParse('cm1'.padEnd(40, '0')).success).toBe(true);
  });

  it('refuses a missing value, other sizes and other characters', () => {
    const values = [null, undefined, '', 'a'.repeat(19), 'a'.repeat(41), 'A'.repeat(20)];

    for (const value of [...values, `${'a'.repeat(19)}-`, ` ${'a'.repeat(20)}`]) {
      expect(idSchema.safeParse(value).success).toBe(false);
    }
  });
});
