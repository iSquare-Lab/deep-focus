import { describe, expect, it } from 'vitest';
import { exampleSessions } from '../src/example';
import {
  addDays,
  dayKey,
  formatMinutes,
  minutesOn,
  restoreSessions,
  startOfWeek,
  streaks,
  totalsByDay,
  weekSummary,
  type Session,
} from '../src/stats';

/** A session ending at a local wall-clock time (the tests run in Europe/Paris). */
const at = (y: number, m: number, d: number, h: number, minutes = 25, label = 'x'): Session => ({
  end: new Date(y, m - 1, d, h, 0).getTime(),
  minutes,
  label,
});

describe('time zone setup', () => {
  it('runs in a zone with daylight saving time', () => {
    // 29 March 2026: Paris moves from UTC+1 to UTC+2.
    expect(new Date(2026, 2, 28, 12).getTimezoneOffset()).toBe(-60);
    expect(new Date(2026, 2, 30, 12).getTimezoneOffset()).toBe(-120);
  });
});

describe('calendar helpers', () => {
  it('formats local day keys', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 0, 6, 0, 0))).toBe('2026-01-06');
  });

  it('adds whole days across the spring and autumn clock changes', () => {
    expect(dayKey(addDays(new Date(2026, 2, 28), 1))).toBe('2026-03-29');
    expect(dayKey(addDays(new Date(2026, 2, 29), 1))).toBe('2026-03-30');
    expect(dayKey(addDays(new Date(2026, 9, 25), 1))).toBe('2026-10-26');
    expect(dayKey(addDays(new Date(2026, 9, 26), -1))).toBe('2026-10-25');
    // Naive "+ 24 hours" arithmetic would land on the wrong day here:
    expect(dayKey(new Date(new Date(2026, 9, 25, 0).getTime() + 24 * 3600_000))).toBe('2026-10-25');
  });

  it('finds the start of a week for Monday and Sunday starts', () => {
    const wed = new Date(2026, 10, 18, 15);
    expect(dayKey(startOfWeek(wed, 1))).toBe('2026-11-16');
    expect(dayKey(startOfWeek(wed, 0))).toBe('2026-11-15');
    const sun = new Date(2026, 10, 22, 8);
    expect(dayKey(startOfWeek(sun, 1))).toBe('2026-11-16');
    expect(dayKey(startOfWeek(sun, 0))).toBe('2026-11-22');
  });
});

describe('weekly aggregation', () => {
  const sessions: Session[] = [
    at(2026, 11, 16, 9),
    at(2026, 11, 16, 10, 50),
    at(2026, 11, 18, 14),
    at(2026, 11, 22, 23, 25), // Sunday late evening
    at(2026, 11, 23, 0, 25), // next Monday just after midnight
    at(2026, 11, 15, 12, 25), // previous Sunday
  ];

  it('sums minutes and sessions for each day of the week', () => {
    const week = weekSummary(sessions, new Date(2026, 10, 18, 12), 1);
    expect(week.days.map((d) => d.key)).toEqual([
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
      '2026-11-21',
      '2026-11-22',
    ]);
    expect(week.days.map((d) => d.minutes)).toEqual([75, 0, 25, 0, 0, 0, 25]);
    expect(week.totalMinutes).toBe(125);
    expect(week.totalSessions).toBe(4);
    expect(week.activeDays).toBe(3);
    expect(week.bestDay?.key).toBe('2026-11-16');
  });

  it('honours a Sunday week start', () => {
    const week = weekSummary(sessions, new Date(2026, 10, 18, 12), 0);
    expect(week.days[0].key).toBe('2026-11-15');
    expect(week.days.map((d) => d.minutes)).toEqual([25, 75, 0, 25, 0, 0, 0]);
  });

  it('moves between weeks with an offset', () => {
    const next = weekSummary(sessions, new Date(2026, 10, 18, 12), 1, 1);
    expect(next.days[0].key).toBe('2026-11-23');
    expect(next.totalMinutes).toBe(25);
    const previous = weekSummary(sessions, new Date(2026, 10, 18, 12), 1, -1);
    expect(previous.days[6].key).toBe('2026-11-15');
    expect(previous.totalMinutes).toBe(25);
  });

  it('keeps seven distinct days in the weeks with a clock change', () => {
    for (const ref of [new Date(2026, 2, 25), new Date(2026, 9, 28)]) {
      const week = weekSummary([], ref, 1);
      const keys = week.days.map((d) => d.key);
      expect(new Set(keys).size).toBe(7);
      for (let i = 1; i < 7; i += 1) {
        expect(dayKey(addDays(week.days[i - 1].date, 1))).toBe(keys[i]);
      }
    }
    const spring = weekSummary([at(2026, 3, 29, 1), at(2026, 3, 29, 3), at(2026, 3, 29, 23)], new Date(2026, 2, 29), 1);
    expect(spring.days[6]).toMatchObject({ key: '2026-03-29', minutes: 75, sessions: 3 });
  });

  it('assigns sessions by local day, not UTC day', () => {
    // 00:30 in Paris is still the previous day in UTC.
    const s = { end: new Date(2026, 10, 19, 0, 30).getTime(), minutes: 25, label: '' };
    expect(new Date(s.end).toISOString().slice(0, 10)).toBe('2026-11-18');
    expect([...totalsByDay([s]).keys()]).toEqual(['2026-11-19']);
  });

  it('skips malformed entries', () => {
    const bad = [{ end: Number.NaN, minutes: 25, label: '' }, { end: Date.now(), minutes: 0, label: '' }];
    expect(totalsByDay(bad).size).toBe(0);
  });

  it('reports minutes for one day', () => {
    expect(minutesOn(sessions, new Date(2026, 10, 16, 20))).toBe(75);
    expect(minutesOn(sessions, new Date(2026, 10, 17, 20))).toBe(0);
  });
});

describe('streaks', () => {
  const days = (keys: Array<[number, number]>) => keys.map(([m, d]) => at(2026, m, d, 10));

  it('counts consecutive days up to today', () => {
    const s = days([
      [11, 14],
      [11, 15],
      [11, 16],
      [11, 17],
    ]);
    expect(streaks(s, new Date(2026, 10, 17, 18))).toEqual({ current: 4, best: 4 });
  });

  it('keeps the streak alive when today has no session yet', () => {
    const s = days([
      [11, 15],
      [11, 16],
    ]);
    expect(streaks(s, new Date(2026, 10, 17, 8)).current).toBe(2);
  });

  it('breaks after a missed day', () => {
    const s = days([
      [11, 10],
      [11, 11],
      [11, 12],
      [11, 15],
    ]);
    expect(streaks(s, new Date(2026, 10, 17, 8))).toEqual({ current: 0, best: 3 });
  });

  it('counts across the autumn clock change and over a month end', () => {
    const s = days([
      [10, 24],
      [10, 25],
      [10, 26],
      [10, 27],
    ]);
    expect(streaks(s, new Date(2026, 9, 27, 20)).current).toBe(4);
    const monthEnd = days([
      [10, 30],
      [10, 31],
      [11, 1],
    ]);
    expect(streaks(monthEnd, new Date(2026, 10, 1, 20))).toEqual({ current: 3, best: 3 });
  });

  it('counts across the spring clock change', () => {
    const s = days([
      [3, 28],
      [3, 29],
      [3, 30],
    ]);
    expect(streaks(s, new Date(2026, 2, 30, 9)).current).toBe(3);
  });

  it('is zero with no history', () => {
    expect(streaks([], new Date())).toEqual({ current: 0, best: 0 });
  });
});

describe('example data and storage', () => {
  it('builds a believable, deterministic example history ending today', () => {
    const now = new Date(2026, 10, 18, 16, 0);
    const a = exampleSessions(now);
    const b = exampleSessions(now);
    expect(a).toEqual(b);
    expect(a.every((s) => s.example && s.end <= now.getTime())).toBe(true);
    expect(streaks(a, now).current).toBeGreaterThanOrEqual(12);
    expect(minutesOn(a, now)).toBe(50);
  });

  it('restores only valid stored sessions', () => {
    const restored = restoreSessions([
      { end: 1, minutes: 25, label: 'ok' },
      { end: 'x', minutes: 25 },
      { end: 2, minutes: -3 },
      null,
      { end: 3, minutes: 50, label: 7 },
    ]);
    expect(restored).toEqual([
      { end: 1, minutes: 25, label: 'ok' },
      { end: 3, minutes: 50, label: '' },
    ]);
    expect(restoreSessions('nope')).toEqual([]);
  });

  it('formats durations', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(60)).toBe('1h');
    expect(formatMinutes(135)).toBe('2h 15m');
  });
});
