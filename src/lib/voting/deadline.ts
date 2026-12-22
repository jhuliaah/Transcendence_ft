import type { ProposalView } from './view';

// A little after the deadline, so a browser clock slightly ahead of the server does not ask early.
export const DEADLINE_MARGIN_MS = 1000;
// The deadline already passed here and the voting is still open: the clock is ahead or the
// closing failed. Ask again, without hammering the server.
export const DEADLINE_RETRY_MS = 15_000;
// The longest delay a timer accepts.
const MAX_TIMER_MS = 2_147_483_647;

// How long until the page should ask the server again, or null when no voting is open.
export function refreshDelay(
  views: readonly Pick<ProposalView, 'status' | 'closesAt'>[],
  now: number
): number | null {
  const open = views.filter((view) => view.status === 'OPEN');
  if (open.length === 0) return null;

  const next = Math.min(...open.map((view) => view.closesAt.getTime()));
  const left = next + DEADLINE_MARGIN_MS - now;

  return left > 0 ? Math.min(left, MAX_TIMER_MS) : DEADLINE_RETRY_MS;
}
