/** Storage keys and the user's preferences, validated when read back. */

export const KEY = {
  settings: 'deep-focus:settings',
  timer: 'deep-focus:timer',
  history: 'deep-focus:history',
  prefs: 'deep-focus:prefs',
  theme: 'deep-focus:theme',
} as const;

export interface Prefs {
  showExample: boolean;
  /** The task field's current text; each session keeps its own copy from when it started. */
  label: string;
  ambientVolume: number;
  chimeVolume: number;
  muted: boolean;
  dailyGoal: number;
  weekStartsOn: 0 | 1;
}

export const DEFAULT_PREFS: Prefs = {
  showExample: true,
  label: '',
  ambientVolume: 50,
  chimeVolume: 70,
  muted: false,
  dailyGoal: 120,
  weekStartsOn: 1,
};

const clamped = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

export function restorePrefs(raw: unknown): Prefs {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    showExample: typeof r.showExample === 'boolean' ? r.showExample : DEFAULT_PREFS.showExample,
    label: typeof r.label === 'string' ? r.label.slice(0, 80) : '',
    ambientVolume: clamped(r.ambientVolume, 0, 100, DEFAULT_PREFS.ambientVolume),
    chimeVolume: clamped(r.chimeVolume, 0, 100, DEFAULT_PREFS.chimeVolume),
    muted: typeof r.muted === 'boolean' ? r.muted : false,
    dailyGoal: clamped(r.dailyGoal, 10, 960, DEFAULT_PREFS.dailyGoal),
    weekStartsOn: r.weekStartsOn === 0 ? 0 : 1,
  };
}
