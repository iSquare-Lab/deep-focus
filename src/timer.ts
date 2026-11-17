/**
 * Pure focus-timer state machine. Every function takes the current time explicitly so the
 * logic is deterministic and testable; the timer counts against absolute end times, so it
 * never drifts and survives a reload or a throttled background tab.
 */

export type Phase = 'focus' | 'short' | 'long';
export type Status = 'idle' | 'running' | 'paused';

export interface TimerSettings {
  focusMinutes: number;
  shortMinutes: number;
  longMinutes: number;
  sessionsPerCycle: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

export const DEFAULT_SETTINGS: TimerSettings = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  sessionsPerCycle: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
};

export interface TimerState {
  phase: Phase;
  status: Status;
  /** Full length of the current phase. */
  durationMs: number;
  /** Time left while idle or paused. */
  remainingMs: number;
  /** Absolute end time while running. */
  endsAt: number | null;
  /** Focus sessions completed in the current cycle. */
  completedInCycle: number;
  /** When the current phase was first started (null until started). */
  phaseStartedAt: number | null;
}

export interface Completion {
  phase: Phase;
  startedAt: number;
  endedAt: number;
  minutes: number;
}

const MINUTE = 60_000;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Normalises user-provided settings into safe bounds. */
export function normaliseSettings(input: Partial<TimerSettings> | null | undefined): TimerSettings {
  const s = input ?? {};
  return {
    focusMinutes: clampInt(s.focusMinutes, 1, 180, DEFAULT_SETTINGS.focusMinutes),
    shortMinutes: clampInt(s.shortMinutes, 1, 60, DEFAULT_SETTINGS.shortMinutes),
    longMinutes: clampInt(s.longMinutes, 1, 90, DEFAULT_SETTINGS.longMinutes),
    sessionsPerCycle: clampInt(s.sessionsPerCycle, 1, 12, DEFAULT_SETTINGS.sessionsPerCycle),
    autoStartBreaks: typeof s.autoStartBreaks === 'boolean' ? s.autoStartBreaks : DEFAULT_SETTINGS.autoStartBreaks,
    autoStartFocus: typeof s.autoStartFocus === 'boolean' ? s.autoStartFocus : DEFAULT_SETTINGS.autoStartFocus,
  };
}

export function phaseDurationMs(phase: Phase, settings: TimerSettings): number {
  const minutes =
    phase === 'focus' ? settings.focusMinutes : phase === 'short' ? settings.shortMinutes : settings.longMinutes;
  return minutes * MINUTE;
}

export function createTimer(settings: TimerSettings, phase: Phase = 'focus', completedInCycle = 0): TimerState {
  const durationMs = phaseDurationMs(phase, settings);
  return {
    phase,
    status: 'idle',
    durationMs,
    remainingMs: durationMs,
    endsAt: null,
    completedInCycle: Math.max(0, Math.min(completedInCycle, settings.sessionsPerCycle)),
    phaseStartedAt: null,
  };
}

export function remainingMs(state: TimerState, now: number): number {
  if (state.status === 'running' && state.endsAt !== null) return Math.max(0, state.endsAt - now);
  return Math.max(0, state.remainingMs);
}

/** Elapsed fraction of the current phase, 0 at the start and 1 at the end. */
export function progress(state: TimerState, now: number): number {
  if (state.durationMs <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remainingMs(state, now) / state.durationMs));
}

export function start(state: TimerState, now: number): TimerState {
  if (state.status === 'running') return state;
  const left = state.remainingMs > 0 ? state.remainingMs : state.durationMs;
  return {
    ...state,
    status: 'running',
    endsAt: now + left,
    remainingMs: left,
    phaseStartedAt: state.phaseStartedAt ?? now,
  };
}

export function pause(state: TimerState, now: number): TimerState {
  if (state.status !== 'running') return state;
  return { ...state, status: 'paused', remainingMs: remainingMs(state, now), endsAt: null };
}

export function toggle(state: TimerState, now: number): TimerState {
  return state.status === 'running' ? pause(state, now) : start(state, now);
}

/** Restarts the current phase from its full length, without running it. */
export function reset(state: TimerState, settings: TimerSettings): TimerState {
  return createTimer(settings, state.phase, state.completedInCycle);
}

/** Jumps to a chosen phase (keeps the cycle position). */
export function selectPhase(state: TimerState, phase: Phase, settings: TimerSettings): TimerState {
  return createTimer(settings, phase, state.completedInCycle);
}

/**
 * Which phase follows `phase`. A completed focus session counts toward the cycle; a skipped
 * one does not. The long break comes after the last focus session of a cycle and resets it.
 */
export function nextPhase(
  phase: Phase,
  completedInCycle: number,
  sessionsPerCycle: number,
  counted: boolean,
): { phase: Phase; completedInCycle: number } {
  if (phase === 'focus') {
    const isLastOfCycle = completedInCycle + 1 >= sessionsPerCycle;
    return {
      phase: isLastOfCycle ? 'long' : 'short',
      completedInCycle: counted ? Math.min(completedInCycle + 1, sessionsPerCycle) : completedInCycle,
    };
  }
  if (phase === 'long') return { phase: 'focus', completedInCycle: 0 };
  return { phase: 'focus', completedInCycle };
}

function shouldAutoStart(phase: Phase, settings: TimerSettings): boolean {
  return phase === 'focus' ? settings.autoStartFocus : settings.autoStartBreaks;
}

/** Moves to the next phase without recording the current one. */
export function skip(state: TimerState, settings: TimerSettings, now: number): TimerState {
  const next = nextPhase(state.phase, state.completedInCycle, settings.sessionsPerCycle, false);
  const idle = createTimer(settings, next.phase, next.completedInCycle);
  return shouldAutoStart(next.phase, settings) && state.status === 'running' ? start(idle, now) : idle;
}

/**
 * Advances the timer to `now`. Completed phases are returned so the caller can record them
 * and play a chime. With auto-start on, several phases may complete while the tab was away;
 * each following phase starts exactly when the previous one ended.
 */
export function tick(
  state: TimerState,
  settings: TimerSettings,
  now: number,
): { state: TimerState; completions: Completion[] } {
  const completions: Completion[] = [];
  let current = state;
  let guard = 0;
  while (current.status === 'running' && current.endsAt !== null && current.endsAt <= now && guard < 500) {
    guard += 1;
    const endedAt = current.endsAt;
    completions.push({
      phase: current.phase,
      startedAt: current.phaseStartedAt ?? endedAt - current.durationMs,
      endedAt,
      minutes: Math.round(current.durationMs / MINUTE),
    });
    const next = nextPhase(current.phase, current.completedInCycle, settings.sessionsPerCycle, true);
    const idle = createTimer(settings, next.phase, next.completedInCycle);
    current = shouldAutoStart(next.phase, settings) ? start(idle, endedAt) : idle;
  }
  return { state: current, completions };
}

/** Applies new settings: an idle timer takes the new length at once, a started one keeps its time. */
export function applySettings(state: TimerState, settings: TimerSettings): TimerState {
  const completedInCycle = Math.min(state.completedInCycle, settings.sessionsPerCycle);
  if (state.status === 'idle') return createTimer(settings, state.phase, completedInCycle);
  return { ...state, completedInCycle };
}

/** 1-based number of the focus session the cycle is on, for "Session 2 of 4". */
export function sessionNumber(state: TimerState, settings: TimerSettings): number {
  if (state.phase === 'focus') return Math.min(state.completedInCycle + 1, settings.sessionsPerCycle);
  return Math.max(1, Math.min(state.completedInCycle, settings.sessionsPerCycle));
}

/** Validates a stored timer so a corrupted or outdated value cannot break the app. */
export function restoreTimer(raw: unknown, settings: TimerSettings): TimerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const phase = r.phase;
  const status = r.status;
  if (phase !== 'focus' && phase !== 'short' && phase !== 'long') return null;
  if (status !== 'idle' && status !== 'running' && status !== 'paused') return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const durationMs = num(r.durationMs);
  const remaining = num(r.remainingMs);
  if (durationMs === null || durationMs <= 0 || remaining === null) return null;
  const endsAt = num(r.endsAt);
  if (status === 'running' && endsAt === null) return null;
  return {
    phase,
    status,
    durationMs,
    remainingMs: Math.min(Math.max(0, remaining), durationMs),
    endsAt: status === 'running' ? endsAt : null,
    completedInCycle: Math.max(0, Math.min(num(r.completedInCycle) ?? 0, settings.sessionsPerCycle)),
    phaseStartedAt: num(r.phaseStartedAt),
  };
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
