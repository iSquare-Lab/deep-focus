// localStorage access that never throws (private mode, quotas, disabled storage): reads give
// null and writes are dropped, so the app keeps working for the visit.

/** The parsed value stored under `key`, or null when missing, unreadable or not JSON. */
export function loadJSON(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

/** Stores `value` as JSON under `key`. */
export function saveJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: the app keeps working for this visit */
  }
}

/** The string stored under `key`, or null. */
export function loadString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Stores a plain string under `key`. */
export function saveString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}
