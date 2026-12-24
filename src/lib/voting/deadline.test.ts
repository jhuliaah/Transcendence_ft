import { describe, expect, it } from 'vitest';
import { DEADLINE_MARGIN_MS, DEADLINE_RETRY_MS, refreshDelay } from './deadline';

const NOW = Date.parse('2026-12-21T12:00:00Z');

function view(status: 'OPEN' | 'APPROVED', secondsFromNow: number) {
  return { status, closesAt: new Date(NOW + secondsFromNow * 1000) };
}

describe('refreshDelay', () => {
  it('asks for nothing when no voting is open', () => {
    expect(refreshDelay([], NOW)).toBeNull();
    expect(refreshDelay([view('APPROVED', 60)], NOW)).toBeNull();
  });

  it('waits for the closest deadline among the open votings', () => {
    const views = [view('OPEN', 600), view('APPROVED', 5), view('OPEN', 60)];

    expect(refreshDelay(views, NOW)).toBe(60_000 + DEADLINE_MARGIN_MS);
  });

  it('asks again later when the deadline passed and the voting is still open', () => {
    expect(refreshDelay([view('OPEN', -30)], NOW)).toBe(DEADLINE_RETRY_MS);
  });

  it('does not exceed the longest delay of a timer', () => {
    expect(refreshDelay([view('OPEN', 60 * 24 * 3600)], NOW)).toBe(2_147_483_647);
  });
});
