import { addDays, startOfDay, type Session } from './stats';

const LABELS = [
  'Write project proposal',
  'Review pull requests',
  'Read: Designing Data-Intensive Applications',
  'Plan next sprint',
  'Sketch onboarding screens',
  'Study Spanish vocabulary',
  'Refactor billing module',
  'Draft newsletter',
];

/** Small seeded PRNG so the example history looks the same on every visit. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Example history relative to `now`: five weeks of sessions with an unbroken run over the
 * last eleven days, and two sessions earlier today. Clearly labelled in the UI.
 */
export function exampleSessions(now: Date): Session[] {
  const rand = mulberry32(20261117);
  const sessions: Session[] = [];
  const today = startOfDay(now);
  for (let back = 35; back >= 1; back -= 1) {
    const day = addDays(today, -back);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const skip = back > 11 && rand() < (weekend ? 0.55 : 0.18);
    if (skip) continue;
    const count = weekend ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 4);
    let hour = 9 + Math.floor(rand() * 2);
    for (let i = 0; i < count; i += 1) {
      const minutes = rand() < 0.2 ? 50 : 25;
      const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, Math.floor(rand() * 50));
      sessions.push({ end: end.getTime(), minutes, label: LABELS[Math.floor(rand() * LABELS.length)], example: true });
      hour += 1 + Math.floor(rand() * 2);
    }
  }
  const nowMs = now.getTime();
  sessions.push({ end: nowMs - 95 * 60_000, minutes: 25, label: LABELS[0], example: true });
  sessions.push({ end: nowMs - 40 * 60_000, minutes: 25, label: LABELS[1], example: true });
  return sessions;
}
