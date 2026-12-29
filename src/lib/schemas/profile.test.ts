import { describe, expect, it } from 'vitest';
import { completeProfileSchema, emailNotificationsSchema, friendAnswerSchema } from './profile';

describe('completeProfileSchema', () => {
  it('accepts a name and trims it', () => {
    const result = completeProfileSchema.safeParse({ name: '  Júlia Almeida  ' });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.name).toBe('Júlia Almeida');
    }
  });

  it('rejects an empty name', () => {
    const result = completeProfileSchema.safeParse({ name: '   ' });

    expect(result.success).toBe(false);
  });

  it('rejects a name longer than 100 characters', () => {
    const result = completeProfileSchema.safeParse({ name: 'a'.repeat(101) });

    expect(result.success).toBe(false);
  });

  it('ignores fields other than the name', () => {
    const result = completeProfileSchema.safeParse({
      name: 'Júlia',
      email: 'other@example.com'
    });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data).toEqual({ name: 'Júlia' });
    }
  });
});

describe('friendAnswerSchema', () => {
  it('accepts an id and trims it', () => {
    const result = friendAnswerSchema.safeParse({ userId: '  cmuser00000000000000001 ' });

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.data.userId).toBe('cmuser00000000000000001');
    }
  });

  it('refuses a missing value, an empty one and something that is not an id', () => {
    for (const userId of [null, undefined, '', '   ', 'user-1', 'a'.repeat(19), 'a'.repeat(41)]) {
      expect(friendAnswerSchema.safeParse({ userId }).success).toBe(false);
    }
  });
});

describe('emailNotificationsSchema', () => {
  it('turns the text of the switch into a boolean', () => {
    expect(emailNotificationsSchema.parse({ enabled: 'true' })).toEqual({ enabled: true });
    expect(emailNotificationsSchema.parse({ enabled: 'false' })).toEqual({ enabled: false });
  });

  it('refuses any other value', () => {
    for (const enabled of [null, undefined, '', 'maybe', 'TRUE', '1', true]) {
      expect(emailNotificationsSchema.safeParse({ enabled }).success).toBe(false);
    }
  });
});
