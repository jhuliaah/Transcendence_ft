import { describe, expect, it } from 'vitest';
import { stableTone, TONES } from './tones';

describe('stableTone', () => {
  it('always gives the same color to the same id', () => {
    expect(stableTone('user-1')).toBe(stableTone('user-1'));
  });

  it('spreads ids over every color', () => {
    const used = new Set(Array.from({ length: 50 }, (_, index) => stableTone(`id-${index}`)));

    expect([...used].sort()).toEqual([...TONES].sort());
  });
});
