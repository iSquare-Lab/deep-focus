/** Keyboard shortcuts (listed in the shortcuts dialog). */

export type ShortcutAction =
  | 'toggle'
  | 'reset'
  | 'skip'
  | 'focus'
  | 'short'
  | 'long'
  | 'task'
  | 'ambient'
  | 'mute'
  | 'theme'
  | 'settings'
  | 'help';

const KEYS: Record<string, ShortcutAction> = {
  ' ': 'toggle',
  k: 'toggle',
  r: 'reset',
  s: 'skip',
  '1': 'focus',
  '2': 'short',
  '3': 'long',
  t: 'task',
  n: 'ambient',
  m: 'mute',
  d: 'theme',
  ',': 'settings',
  '?': 'help',
};

/** The action for a key press; letters match in either case. */
export function actionForKey(key: string): ShortcutAction | null {
  const k = key.length === 1 ? key.toLowerCase() : key;
  return Object.hasOwn(KEYS, k) ? KEYS[k] : null;
}

/**
 * Whether a key press should be left alone: with a modifier, while typing in a field, or Space
 * on a button or link (which presses that control instead of starting the timer).
 */
export function ignoreKey(
  e: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'metaKey' | 'ctrlKey' | 'altKey'>,
  target: { inField: boolean; onControl: boolean },
): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return true;
  if (target.inField) return true;
  return e.key === ' ' && target.onControl;
}

/** Calls `run` for shortcut keys, unless `blocked()` (a dialog is open). */
export function bindShortcuts(run: (action: ShortcutAction) => void, blocked: () => boolean): void {
  document.addEventListener('keydown', (e) => {
    if (blocked()) return;
    const node = e.target instanceof Element ? e.target : null;
    const inField = Boolean(node?.closest('input, textarea, select, [contenteditable="true"]'));
    const onControl = Boolean(node?.closest('button, a'));
    if (ignoreKey(e, { inField, onControl })) return;
    const action = actionForKey(e.key);
    if (!action) return;
    // Keep Space from scrolling, "t" from typing into the field it focuses, and "," and "?" quiet.
    if (action === 'toggle' || action === 'task' || action === 'settings' || action === 'help') e.preventDefault();
    run(action);
  });
}
