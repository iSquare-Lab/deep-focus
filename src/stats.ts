/**
 * Focus history aggregation: days, weeks and streaks. Days are calendar days in the local
 * time zone; arithmetic goes through the Date constructor (year, month, day) so days are
 * always whole calendar days, even across daylight-saving changes (23- or 25-hour days).
 */

export interface Session {
  /** End time (epoch milliseconds). */
  end: number;
  minutes: number;
  label: string;
  example?: boolean;
}

export interface DaySummary {
  key: string;
  date: Date;
  minutes: number;
  sessions: number;
}

export interface WeekSummary {
  start: Date;
  end: Date;
  days: DaySummary[];
  totalMinutes: number;
  totalSessions: number;
  activeDays: number;
  bestDay: DaySummary | null;
}

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Local midnight of the day containing `date`. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Adds whole calendar days (DST-safe). */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** First day of the week containing `date` (0 = Sunday, 1 = Monday). */
export function startOfWeek(date: Date, weekStartsOn: 0 | 1 = 1): Date {
  const day = date.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  return addDays(date, -diff);
}

/** Minutes and session count per local day key. */
export function totalsByDay(sessions: readonly Session[]): Map<string, { minutes: number; sessions: number }> {
  const totals = new Map<string, { minutes: number; sessions: number }>();
  for (const s of sessions) {
    if (!Number.isFinite(s.end) || !Number.isFinite(s.minutes) || s.minutes <= 0) continue;
    const key = dayKey(new Date(s.end));
    const entry = totals.get(key) ?? { minutes: 0, sessions: 0 };
    entry.minutes += s.minutes;
    entry.sessions += 1;
    totals.set(key, entry);
  }
  return totals;
}

/** The week containing `reference`, shifted by `weekOffset` weeks (-1 = previous week). */
export function weekSummary(
  sessions: readonly Session[],
  reference: Date,
  weekStartsOn: 0 | 1 = 1,
  weekOffset = 0,
): WeekSummary {
  const totals = totalsByDay(sessions);
  const start = addDays(startOfWeek(reference, weekStartsOn), weekOffset * 7);
  const days: DaySummary[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(start, i);
    const key = dayKey(date);
    const t = totals.get(key);
    days.push({ key, date, minutes: t?.minutes ?? 0, sessions: t?.sessions ?? 0 });
  }
  let bestDay: DaySummary | null = null;
  for (const d of days) if (d.minutes > 0 && (!bestDay || d.minutes > bestDay.minutes)) bestDay = d;
  return {
    start,
    end: addDays(start, 6),
    days,
    totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0),
    totalSessions: days.reduce((sum, d) => sum + d.sessions, 0),
    activeDays: days.filter((d) => d.minutes > 0).length,
    bestDay,
  };
}

/**
 * Current streak: consecutive days with focus time ending today, or ending yesterday when
 * today has none yet (the streak is still alive until the day is over). Best: longest run.
 */
export function streaks(sessions: readonly Session[], today: Date): { current: number; best: number } {
  const active = new Set(totalsByDay(sessions).keys());
  if (active.size === 0) return { current: 0, best: 0 };

  let cursor = startOfDay(today);
  if (!active.has(dayKey(cursor))) cursor = addDays(cursor, -1);
  let current = 0;
  while (active.has(dayKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = [...active].toSorted();
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of sorted) {
    if (previous !== null && dayKey(addDays(parseDayKey(previous), 1)) === key) run += 1;
    else run = 1;
    best = Math.max(best, run);
    previous = key;
  }
  return { current, best: Math.max(best, current) };
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function minutesOn(sessions: readonly Session[], date: Date): number {
  return totalsByDay(sessions).get(dayKey(date))?.minutes ?? 0;
}

export function formatMinutes(total: number): string {
  const minutes = Math.round(total);
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Validates stored sessions, dropping anything malformed. */
export function restoreSessions(raw: unknown): Session[] {
  if (!Array.isArray(raw)) return [];
  const out: Session[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.end !== 'number' || !Number.isFinite(r.end)) continue;
    if (typeof r.minutes !== 'number' || !Number.isFinite(r.minutes) || r.minutes <= 0 || r.minutes > 1440) continue;
    out.push({ end: r.end, minutes: r.minutes, label: typeof r.label === 'string' ? r.label.slice(0, 80) : '' });
  }
  return out;
}
