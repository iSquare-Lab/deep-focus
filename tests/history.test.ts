import { describe, expect, it } from 'vitest';
import { addSessions } from '../src/history';
import { DEFAULT_PREFS, restorePrefs } from '../src/prefs';
import type { Session } from '../src/stats';

const s = (end: number, label = 'x'): Session => ({ end, minutes: 25, label });

describe('adding finished sessions', () => {
  it('counts a session two tabs both saw finish only once', () => {
    const tabA = addSessions([s(1)], [s(2, 'from A')]);
    // Tab B finishes the same session: it merges what A saved, then adds its own copy.
    const tabB = addSessions(addSessions([s(1)], tabA), [s(2, 'from B')]);
    expect(tabB).toEqual([s(1), s(2, 'from A')]);
  });

  it('keeps the history in time order', () => {
    expect(addSessions([s(5)], [s(3), s(9)]).map((x) => x.end)).toEqual([3, 5, 9]);
  });

  it('keeps only the newest sessions, in memory too', () => {
    const many = Array.from({ length: 10 }, (_, i) => s(i));
    expect(addSessions(many, [s(10)], 4).map((x) => x.end)).toEqual([7, 8, 9, 10]);
  });

  it('does not change the history it was given', () => {
    const history = [s(1)];
    addSessions(history, [s(2)]);
    expect(history).toEqual([s(1)]);
  });
});

describe('preferences', () => {
  it('falls back to the defaults for anything missing or broken', () => {
    expect(restorePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(restorePrefs({ dailyGoal: 'lots', muted: 'yes', weekStartsOn: 3 })).toEqual(DEFAULT_PREFS);
  });

  it('clamps numbers and shortens the task', () => {
    const p = restorePrefs({ dailyGoal: 5000, chimeVolume: -4, ambientVolume: 33.6, label: 'y'.repeat(90) });
    expect(p).toMatchObject({ dailyGoal: 960, chimeVolume: 0, ambientVolume: 34 });
    expect(p.label).toHaveLength(80);
  });
});
