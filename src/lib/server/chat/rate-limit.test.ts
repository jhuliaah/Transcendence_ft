import { describe, expect, it } from 'vitest';
import { RATE_LIMIT } from '../../chat/limits';
import { checkRateLimit } from './rate-limit';

describe('checkRateLimit', () => {
  it('allows up to the limit in the window, then denies', () => {
    const store = new Map<string, number[]>();

    for (let i = 0; i < RATE_LIMIT.maxMessages; i++) {
      expect(checkRateLimit('u1', 1000 + i, store)).toBe(true);
    }

    expect(checkRateLimit('u1', 1000 + RATE_LIMIT.maxMessages, store)).toBe(false);
  });

  it('allows again once the window has passed', () => {
    const store = new Map<string, number[]>();

    for (let i = 0; i < RATE_LIMIT.maxMessages; i++) checkRateLimit('u1', 0, store);

    expect(checkRateLimit('u1', RATE_LIMIT.windowMs, store)).toBe(true);
  });

  it('counts each user apart', () => {
    const store = new Map<string, number[]>();

    for (let i = 0; i < RATE_LIMIT.maxMessages; i++) checkRateLimit('u1', 0, store);

    expect(checkRateLimit('u2', 0, store)).toBe(true);
  });
});
