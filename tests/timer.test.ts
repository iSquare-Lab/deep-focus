import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  applySettings,
  createTimer,
  formatClock,
  nextPhase,
  normaliseSettings,
  pause,
  progress,
  remainingMs,
  reset,
  restoreTimer,
  selectPhase,
  sessionNumber,
  skip,
  start,
  tick,
  toggle,
  type TimerSettings,
} from '../src/timer';

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 17, 9, 0, 0);
const S: TimerSettings = { ...DEFAULT_SETTINGS };

describe('timer basics', () => {
  it('starts idle at the full focus length', () => {
    const t = createTimer(S);
    expect(t).toMatchObject({ phase: 'focus', status: 'idle', durationMs: 25 * MIN, remainingMs: 25 * MIN });
    expect(remainingMs(t, T0)).toBe(25 * MIN);
    expect(progress(t, T0)).toBe(0);
  });

  it('counts down against an absolute end time', () => {
    const t = start(createTimer(S), T0);
    expect(t.status).toBe('running');
    expect(t.endsAt).toBe(T0 + 25 * MIN);
    expect(t.phaseStartedAt).toBe(T0);
    expect(remainingMs(t, T0 + 10 * MIN)).toBe(15 * MIN);
    expect(progress(t, T0 + 10 * MIN)).toBeCloseTo(0.4);
  });

  it('pauses and resumes without losing or gaining time', () => {
    let t = start(createTimer(S), T0);
    t = pause(t, T0 + 5 * MIN);
    expect(t.status).toBe('paused');
    expect(remainingMs(t, T0 + 60 * MIN)).toBe(20 * MIN);
    t = start(t, T0 + 60 * MIN);
    expect(t.endsAt).toBe(T0 + 80 * MIN);
    expect(t.phaseStartedAt).toBe(T0);
  });

  it('toggle switches between running and paused; repeated start or pause is a no-op', () => {
    let t = toggle(createTimer(S), T0);
    expect(t.status).toBe('running');
    expect(start(t, T0 + MIN)).toBe(t);
    t = toggle(t, T0 + MIN);
    expect(t.status).toBe('paused');
    expect(pause(t, T0 + 2 * MIN)).toBe(t);
  });

  it('reset restores the full phase but keeps the cycle position', () => {
    let t = createTimer(S, 'focus', 2);
    t = start(t, T0);
    t = reset(t, S);
    expect(t).toMatchObject({ phase: 'focus', status: 'idle', remainingMs: 25 * MIN, completedInCycle: 2 });
  });

  it('selecting a phase gives an idle timer of that length', () => {
    const t = selectPhase(start(createTimer(S), T0), 'long', S);
    expect(t).toMatchObject({ phase: 'long', status: 'idle', durationMs: 15 * MIN });
  });
});

describe('cycle order', () => {
  it('follows focus with short breaks and the last focus of a cycle with a long break', () => {
    expect(nextPhase('focus', 0, 4, true)).toEqual({ phase: 'short', completedInCycle: 1 });
    expect(nextPhase('short', 1, 4, true)).toEqual({ phase: 'focus', completedInCycle: 1 });
    expect(nextPhase('focus', 3, 4, true)).toEqual({ phase: 'long', completedInCycle: 4 });
    expect(nextPhase('long', 4, 4, true)).toEqual({ phase: 'focus', completedInCycle: 0 });
  });

  it('a skipped focus session does not count toward the cycle', () => {
    expect(nextPhase('focus', 1, 4, false)).toEqual({ phase: 'short', completedInCycle: 1 });
  });

  it('with one session per cycle every break is long', () => {
    expect(nextPhase('focus', 0, 1, true).phase).toBe('long');
  });

  it('runs a whole cycle of four sessions through tick', () => {
    let t = createTimer(S);
    let now = T0;
    const phases: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      t = start(t, now);
      now = t.endsAt!;
      const r = tick(t, S, now);
      expect(r.completions).toHaveLength(1);
      phases.push(r.completions[0].phase);
      t = r.state;
    }
    expect(phases).toEqual(['focus', 'short', 'focus', 'short', 'focus', 'short', 'focus', 'long']);
    expect(t).toMatchObject({ phase: 'focus', completedInCycle: 0, status: 'idle' });
  });
});

describe('tick', () => {
  it('does nothing before the end', () => {
    const t = start(createTimer(S), T0);
    const r = tick(t, S, T0 + 24 * MIN);
    expect(r.completions).toEqual([]);
    expect(r.state).toBe(t);
  });

  it('records a completed focus session with its real start and end', () => {
    let t = start(createTimer(S), T0);
    t = pause(t, T0 + 10 * MIN);
    t = start(t, T0 + 12 * MIN);
    const r = tick(t, S, T0 + 40 * MIN);
    expect(r.completions).toEqual([{ phase: 'focus', startedAt: T0, endedAt: T0 + 27 * MIN, minutes: 25 }]);
    expect(r.state).toMatchObject({ phase: 'short', status: 'idle', completedInCycle: 1 });
  });

  it('auto-starts breaks exactly when focus ends', () => {
    const auto = { ...S, autoStartBreaks: true };
    const r = tick(start(createTimer(auto), T0), auto, T0 + 26 * MIN);
    expect(r.state).toMatchObject({ phase: 'short', status: 'running', endsAt: T0 + 30 * MIN });
    expect(remainingMs(r.state, T0 + 26 * MIN)).toBe(4 * MIN);
  });

  it('catches up on several phases that ended while the tab was away', () => {
    const auto = { ...S, autoStartBreaks: true, autoStartFocus: true };
    const r = tick(start(createTimer(auto), T0), auto, T0 + 57 * MIN);
    // 25 focus + 5 break + 25 focus = 55, then a 5 minute break is running.
    expect(r.completions.map((c) => c.phase)).toEqual(['focus', 'short', 'focus']);
    expect(r.completions[2]).toMatchObject({ startedAt: T0 + 30 * MIN, endedAt: T0 + 55 * MIN });
    expect(r.state).toMatchObject({ phase: 'short', status: 'running', completedInCycle: 2 });
  });

  it('never loops forever', () => {
    const auto = { ...normaliseSettings({ focusMinutes: 1, shortMinutes: 1 }), autoStartBreaks: true, autoStartFocus: true };
    const r = tick(start(createTimer(auto), T0), auto, T0 + 365 * 24 * 60 * MIN);
    expect(r.completions.length).toBe(500);
  });

  it('ignores paused and idle timers', () => {
    const paused = pause(start(createTimer(S), T0), T0 + MIN);
    expect(tick(paused, S, T0 + 999 * MIN).completions).toEqual([]);
    expect(tick(createTimer(S), S, T0 + 999 * MIN).completions).toEqual([]);
  });
});

describe('skip', () => {
  it('moves on without counting the session', () => {
    const t = skip(start(createTimer(S, 'focus', 1), T0), S, T0 + MIN);
    expect(t).toMatchObject({ phase: 'short', status: 'idle', completedInCycle: 1 });
  });

  it('keeps running when the next phase auto-starts', () => {
    const auto = { ...S, autoStartBreaks: true };
    const t = skip(start(createTimer(auto), T0), auto, T0 + MIN);
    expect(t).toMatchObject({ phase: 'short', status: 'running', endsAt: T0 + 6 * MIN });
  });

  it('after a long break returns to the first session', () => {
    const t = skip(createTimer(S, 'long', 4), S, T0);
    expect(t).toMatchObject({ phase: 'focus', completedInCycle: 0 });
  });
});

describe('settings', () => {
  it('clamps and fills invalid values', () => {
    expect(normaliseSettings({ focusMinutes: 0, shortMinutes: 999, sessionsPerCycle: Number.NaN })).toMatchObject({
      focusMinutes: 1,
      shortMinutes: 60,
      sessionsPerCycle: 4,
    });
    expect(normaliseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('an idle timer takes new lengths at once, a running one keeps its time', () => {
    const longer = { ...S, focusMinutes: 50 };
    expect(applySettings(createTimer(S), longer).durationMs).toBe(50 * MIN);
    const running = start(createTimer(S), T0);
    expect(applySettings(running, longer).endsAt).toBe(T0 + 25 * MIN);
  });

  it('a shorter cycle clamps the completed count', () => {
    const t = applySettings(createTimer(S, 'short', 3), { ...S, sessionsPerCycle: 2 });
    expect(t.completedInCycle).toBe(2);
  });

  it('numbers the session within the cycle', () => {
    expect(sessionNumber(createTimer(S, 'focus', 2), S)).toBe(3);
    expect(sessionNumber(createTimer(S, 'short', 2), S)).toBe(2);
  });
});

describe('restore and format', () => {
  it('restores a valid stored timer and rejects broken ones', () => {
    const t = start(createTimer(S), T0);
    expect(restoreTimer(JSON.parse(JSON.stringify(t)), S)).toEqual(t);
    expect(restoreTimer(null, S)).toBeNull();
    expect(restoreTimer({ ...t, phase: 'nap' }, S)).toBeNull();
    expect(restoreTimer({ ...t, endsAt: null }, S)).toBeNull();
    expect(restoreTimer({ ...t, durationMs: -1 }, S)).toBeNull();
  });

  it('formats clocks, rounding partial seconds up', () => {
    expect(formatClock(25 * MIN)).toBe('25:00');
    expect(formatClock(59_001)).toBe('01:00');
    expect(formatClock(1)).toBe('00:01');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(90 * MIN)).toBe('1:30:00');
  });
});
