import type { Session } from './stats';

/** How many finished sessions are kept. */
export const HISTORY_LIMIT = 5000;

/**
 * Adds sessions to the history, oldest first. A session whose end time is already recorded is
 * skipped: two tabs running the same timer both see it finish, and the second must not count it
 * again. Only the newest `limit` sessions are kept, in memory as well as in storage.
 */
export function addSessions(
  history: readonly Session[],
  added: readonly Session[],
  limit = HISTORY_LIMIT,
): Session[] {
  const seen = new Set(history.map((s) => s.end));
  const merged = [...history];
  for (const s of added) {
    if (seen.has(s.end)) continue;
    seen.add(s.end);
    merged.push(s);
  }
  return merged.toSorted((a, b) => a.end - b.end).slice(-limit);
}
