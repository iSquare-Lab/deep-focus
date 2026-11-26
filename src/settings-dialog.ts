/** The settings dialog: fills the form, checks it with inline messages, and hands back the values. */
import { setUpDialog } from './dialogs';
import type { ElementType } from './dom';
import type { Prefs } from './prefs';
import type { TimerSettings } from './timer';

/** The number fields and their allowed ranges (the same bounds the app clamps to). */
export const NUMBER_FIELDS = {
  focusMinutes: { min: 1, max: 180 },
  shortMinutes: { min: 1, max: 60 },
  longMinutes: { min: 1, max: 90 },
  sessionsPerCycle: { min: 1, max: 12 },
  dailyGoal: { min: 10, max: 960 },
} as const;

export type NumberField = keyof typeof NUMBER_FIELDS;

/** The message for a number field, or null when the value is fine. */
export function fieldError(raw: string, field: NumberField): string | null {
  const { min, max } = NUMBER_FIELDS[field];
  const text = raw.trim();
  const n = Number(text);
  if (text === '' || !Number.isInteger(n) || n < min || n > max) return `Enter a whole number from ${min} to ${max}.`;
  return null;
}

export interface SettingsValues {
  settings: TimerSettings;
  prefs: Pick<Prefs, 'dailyGoal' | 'weekStartsOn' | 'chimeVolume'>;
}

export function setUpSettings(options: {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  fallbackFocus: HTMLElement;
  current: () => SettingsValues;
  onSave: (values: SettingsValues) => void;
}): () => void {
  const { dialog, form } = options;
  const open = setUpDialog(dialog, options.fallbackFocus);
  function field<T extends Element>(name: string, type: ElementType<T>): T {
    const node = form.elements.namedItem(name);
    if (!(node instanceof type)) throw new Error(`Settings field ${name} is missing`);
    return node;
  }
  const numberInput = (name: NumberField) => field(name, HTMLInputElement);
  const checkbox = (name: 'autoStartBreaks' | 'autoStartFocus') => field(name, HTMLInputElement);
  const weekStart = () => field('weekStartsOn', HTMLSelectElement);
  const chime = () => field('chimeVolume', HTMLInputElement);
  const n = (name: NumberField) => Number(numberInput(name).value);
  const errorFor = (name: NumberField) => document.getElementById(`${name}-error`);

  function showError(name: NumberField, message: string | null): void {
    const input = numberInput(name);
    const error = errorFor(name);
    if (!error) return;
    error.textContent = message ?? '';
    error.hidden = message === null;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function check(name: NumberField): boolean {
    const input = numberInput(name);
    // Text a number field can't parse reads as '' here, which gets the same message.
    const message = fieldError(input.validity.badInput ? '' : input.value, name);
    showError(name, message);
    return message === null;
  }

  const names = Object.keys(NUMBER_FIELDS) as NumberField[];
  for (const name of names) {
    // Once a message shows, it clears as soon as the value is fixed.
    numberInput(name).addEventListener('input', () => {
      if (numberInput(name).hasAttribute('aria-invalid')) check(name);
    });
  }

  // Only "Save" submits (Enter in a field saves too); method="dialog" then closes the dialog.
  form.addEventListener('submit', (e) => {
    const invalid = names.filter((name) => !check(name));
    if (invalid.length > 0) {
      e.preventDefault();
      numberInput(invalid[0]).focus();
      return;
    }
    options.onSave({
      settings: {
        focusMinutes: n('focusMinutes'),
        shortMinutes: n('shortMinutes'),
        longMinutes: n('longMinutes'),
        sessionsPerCycle: n('sessionsPerCycle'),
        autoStartBreaks: checkbox('autoStartBreaks').checked,
        autoStartFocus: checkbox('autoStartFocus').checked,
      },
      prefs: {
        dailyGoal: n('dailyGoal'),
        weekStartsOn: weekStart().value === '0' ? 0 : 1,
        chimeVolume: Number(chime().value),
      },
    });
  });

  return () => {
    const { settings, prefs } = options.current();
    const numbers: Record<NumberField, number> = {
      focusMinutes: settings.focusMinutes,
      shortMinutes: settings.shortMinutes,
      longMinutes: settings.longMinutes,
      sessionsPerCycle: settings.sessionsPerCycle,
      dailyGoal: prefs.dailyGoal,
    };
    for (const name of names) {
      numberInput(name).value = String(numbers[name]);
      showError(name, null);
    }
    checkbox('autoStartBreaks').checked = settings.autoStartBreaks;
    checkbox('autoStartFocus').checked = settings.autoStartFocus;
    weekStart().value = String(prefs.weekStartsOn);
    chime().value = String(prefs.chimeVolume);
    open();
  };
}
