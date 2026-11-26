import '@fontsource-variable/manrope';
import './styles/index.css';
import { chime, setAmbient, tap, unlockAudio, type AmbientKind } from './audio';
import { setUpDialog } from './dialogs';
import { must } from './dom';
import { exampleSessions } from './example';
import { addSessions } from './history';
import { icons } from './icons';
import { KEY, restorePrefs } from './prefs';
import { setUpSettings } from './settings-dialog';
import { bindShortcuts, type ShortcutAction } from './shortcuts';
import { restoreSessions, type Session } from './stats';
import { createStatsView } from './stats-view';
import { loadJSON, saveJSON } from './storage';
import { setUpTheme } from './theme';
import {
  applySettings,
  createTimer,
  finishedElsewhere,
  formatClock,
  nameSession,
  normaliseSettings,
  pause,
  remainingMs,
  reset,
  restoreTimer,
  selectPhase,
  skip,
  start,
  tick,
  type Completion,
  type Phase,
  type TimerSettings,
  type TimerState,
} from './timer';
import { createTimerView, PHASE_NAME } from './timer-view';

const AMBIENTS: AmbientKind[] = ['off', 'brown', 'rain', 'waves'];

// ---------- state ----------
const loadSettings = () => normaliseSettings(loadJSON(KEY.settings) as Partial<TimerSettings> | null);
let settings = loadSettings();
const prefs = restorePrefs(loadJSON(KEY.prefs));
let history: Session[] = restoreSessions(loadJSON(KEY.history));
let timer: TimerState =
  restoreTimer(loadJSON(KEY.timer), settings, Date.now()) ??
  createTimer(settings, 'focus', prefs.showExample ? 2 : 0);
let ambient: AmbientKind = 'off';
let weekOffset = 0;
let examples: Session[] = prefs.showExample ? exampleSessions(new Date()) : [];
let titleFlash: number | null = null;

const persistTimer = () => saveJSON(KEY.timer, timer);
const persistPrefs = () => saveJSON(KEY.prefs, prefs);

// ---------- elements ----------
const el = {
  timerCard: must('timer', HTMLElement),
  start: must('start-btn', HTMLButtonElement),
  reset: must('reset-btn', HTMLButtonElement),
  skip: must('skip-btn', HTMLButtonElement),
  task: must('task-input', HTMLInputElement),
  volume: must('ambient-volume', HTMLInputElement),
  theme: must('theme-btn', HTMLButtonElement),
  prevWeek: must('prev-week', HTMLButtonElement),
  nextWeek: must('next-week', HTMLButtonElement),
  clearExample: must('clear-example', HTMLButtonElement),
  live: must('live', HTMLElement),
  settingsDialog: must('settings-dialog', HTMLDialogElement),
  shortcutsDialog: must('shortcuts-dialog', HTMLDialogElement),
};

for (const node of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  const name = node.dataset.icon;
  if (name && Object.hasOwn(icons, name)) node.insertAdjacentHTML('afterbegin', icons[name as keyof typeof icons]);
}

const toggleTheme = setUpTheme(el.theme);
const timerView = createTimerView();
const statsView = createStatsView();

// ---------- rendering ----------
const renderTimer = (now = Date.now()) => timerView.render(timer, settings, now, titleFlash === null);

function renderStats(): void {
  statsView({
    sessions: prefs.showExample ? [...examples, ...history] : history,
    now: new Date(),
    weekOffset,
    weekStartsOn: prefs.weekStartsOn,
    dailyGoal: prefs.dailyGoal,
    showExample: prefs.showExample,
  });
}

function announce(message: string): void {
  el.live.textContent = '';
  window.setTimeout(() => (el.live.textContent = message), 50);
}

// ---------- title flash while the tab is hidden ----------
function flashTitle(message: string): void {
  stopFlash();
  if (!document.hidden) return;
  let on = true;
  document.title = message;
  titleFlash = window.setInterval(() => {
    on = !on;
    document.title = on ? message : 'Deep Focus';
  }, 1400);
}

function stopFlash(): void {
  if (titleFlash !== null) {
    window.clearInterval(titleFlash);
    titleFlash = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    stopFlash();
    loop();
  }
});

// ---------- timer actions ----------
const chimeVolume = () => (prefs.muted ? 0 : prefs.chimeVolume / 100);

function record(completions: Completion[], audible: boolean): void {
  if (completions.length === 0) return;
  const focused = completions
    .filter((c) => c.phase === 'focus')
    .map((c): Session => ({ end: c.endedAt, minutes: c.minutes, label: c.label }));
  if (focused.length > 0) {
    // Merge with what another tab may have saved, so a session both tabs saw finish counts once.
    history = addSessions(addSessions(history, restoreSessions(loadJSON(KEY.history))), focused);
    saveJSON(KEY.history, history);
  }
  renderStats();
  if (!audible) return;
  const last = completions[completions.length - 1];
  const breakNext = last.phase === 'focus';
  chime(chimeVolume(), breakNext ? 'break' : 'focus');
  announce(
    breakNext
      ? `Focus session complete. Time for a ${timer.phase === 'long' ? 'long' : 'short'} break.`
      : 'Break over. Ready to focus.',
  );
  flashTitle(breakNext ? 'Time for a break · Deep Focus' : 'Back to focus · Deep Focus');
  if (focused.length > 0) {
    document.body.classList.add('celebrate');
    window.setTimeout(() => document.body.classList.remove('celebrate'), 1600);
  }
}

function loop(): void {
  const now = Date.now();
  const result = tick(timer, settings, now, prefs.label);
  if (result.completions.length > 0) {
    const stored = restoreTimer(loadJSON(KEY.timer), settings, now);
    if (stored && finishedElsewhere(timer, stored)) {
      // Another tab got there first and has chimed: take its timer and only merge the history.
      timer = stored;
      record(result.completions, false);
    } else {
      timer = result.state;
      persistTimer();
      record(result.completions, true);
    }
  }
  renderTimer(now);
}

function update(next: TimerState, sound?: 'up' | 'down'): void {
  timer = next;
  persistTimer();
  stopFlash();
  if (sound) tap(chimeVolume(), sound === 'up');
  renderTimer();
}

function toggleTimer(): void {
  unlockAudio();
  const now = Date.now();
  if (timer.status === 'running') {
    update(pause(timer, now), 'down');
    announce(`Paused at ${formatClock(remainingMs(timer, now))}.`);
  } else {
    update(start(timer, now, prefs.label), 'up');
    announce(`${PHASE_NAME[timer.phase]} started.`);
  }
}

function resetTimer(): void {
  update(reset(timer, settings));
  announce(`${PHASE_NAME[timer.phase]} reset.`);
}

function skipPhase(): void {
  unlockAudio();
  update(skip(timer, settings, Date.now(), prefs.label));
  announce(`Skipped to ${PHASE_NAME[timer.phase].toLowerCase()}.`);
}

function choosePhase(phase: Phase): void {
  if (phase === timer.phase && timer.status === 'idle') return;
  update(selectPhase(timer, phase, settings));
  announce(`${PHASE_NAME[phase]} selected.`);
}

function chooseAmbient(kind: AmbientKind): void {
  unlockAudio();
  ambient = kind;
  setAmbient(kind, prefs.ambientVolume / 100);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-ambient]')) {
    b.setAttribute('aria-pressed', String(b.dataset.ambient === kind));
  }
}

function nextAmbient(): void {
  const next = AMBIENTS[(AMBIENTS.indexOf(ambient) + 1) % AMBIENTS.length];
  chooseAmbient(next);
  announce(next === 'off' ? 'Ambient sound off.' : `Ambient sound: ${next}.`);
}

function toggleMute(): void {
  prefs.muted = !prefs.muted;
  persistPrefs();
  announce(prefs.muted ? 'Chime muted.' : 'Chime on.');
}

// ---------- dialogs ----------
const openShortcuts = setUpDialog(el.shortcutsDialog, el.timerCard);
const openSettings = setUpSettings({
  dialog: el.settingsDialog,
  form: must('settings-form', HTMLFormElement),
  fallbackFocus: el.timerCard,
  current: () => ({ settings, prefs }),
  onSave(values) {
    settings = normaliseSettings(values.settings);
    saveJSON(KEY.settings, settings);
    Object.assign(prefs, restorePrefs({ ...prefs, ...values.prefs }));
    persistPrefs();
    timer = applySettings(timer, settings);
    persistTimer();
    timerView.invalidate();
    renderTimer();
    renderStats();
    announce('Settings saved.');
  },
});

// ---------- events ----------
el.start.addEventListener('click', toggleTimer);
el.reset.addEventListener('click', resetTimer);
el.skip.addEventListener('click', skipPhase);
el.theme.addEventListener('click', toggleTheme);
must('settings-btn', HTMLButtonElement).addEventListener('click', openSettings);
must('shortcuts-btn', HTMLButtonElement).addEventListener('click', openShortcuts);

for (const tab of document.querySelectorAll<HTMLButtonElement>('.phase-tab')) {
  const phase = tab.dataset.phase;
  if (phase === 'focus' || phase === 'short' || phase === 'long') tab.addEventListener('click', () => choosePhase(phase));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-ambient]')) {
  const kind = AMBIENTS.find((k) => k === b.dataset.ambient);
  if (kind) b.addEventListener('click', () => chooseAmbient(kind));
}

el.volume.value = String(prefs.ambientVolume);
el.volume.addEventListener('input', () => {
  prefs.ambientVolume = Number(el.volume.value);
  persistPrefs();
  if (ambient !== 'off') setAmbient(ambient, prefs.ambientVolume / 100);
});

el.task.value = prefs.label;
el.task.addEventListener('input', () => {
  prefs.label = el.task.value.slice(0, 80);
  persistPrefs();
});
// A session started before the task was typed takes the task once it's entered.
el.task.addEventListener('change', () => {
  const named = nameSession(timer, prefs.label);
  if (named !== timer) {
    timer = named;
    persistTimer();
  }
});
el.task.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === 'Escape') el.task.blur();
});

el.prevWeek.addEventListener('click', () => {
  weekOffset -= 1;
  renderStats();
});
el.nextWeek.addEventListener('click', () => {
  weekOffset = Math.min(0, weekOffset + 1);
  renderStats();
  if (weekOffset === 0) el.prevWeek.focus();
});

el.clearExample.addEventListener('click', () => {
  prefs.showExample = false;
  examples = [];
  persistPrefs();
  if (timer.status === 'idle' && history.length === 0) {
    timer = createTimer(settings, 'focus', 0);
    persistTimer();
  }
  renderStats();
  renderTimer();
  el.prevWeek.focus();
  announce('Example data cleared.');
});

const shortcuts: Record<ShortcutAction, () => void> = {
  toggle: toggleTimer,
  reset: resetTimer,
  skip: skipPhase,
  focus: () => choosePhase('focus'),
  short: () => choosePhase('short'),
  long: () => choosePhase('long'),
  task: () => {
    el.task.focus();
    el.task.select();
  },
  ambient: nextAmbient,
  mute: toggleMute,
  theme: toggleTheme,
  settings: openSettings,
  help: openShortcuts,
};
bindShortcuts(
  (action) => shortcuts[action](),
  () => el.settingsDialog.open || el.shortcutsDialog.open,
);

// ---------- other tabs ----------
// Tabs share one timer: a start, pause or finished session in one shows in all of them.
window.addEventListener('storage', (e) => {
  if (e.key === KEY.timer) {
    timer = restoreTimer(loadJSON(KEY.timer), settings, Date.now()) ?? timer;
    renderTimer();
  } else if (e.key === KEY.history) {
    history = restoreSessions(loadJSON(KEY.history));
    renderStats();
  } else if (e.key === KEY.settings) {
    settings = loadSettings();
    timerView.invalidate();
    renderTimer();
  } else if (e.key === KEY.prefs) {
    Object.assign(prefs, restorePrefs(loadJSON(KEY.prefs)));
    if (!prefs.showExample) examples = [];
    if (document.activeElement !== el.task) el.task.value = prefs.label;
    el.volume.value = String(prefs.ambientVolume);
    renderStats();
  }
});

// Refresh the stats when the day changes (midnight); the example history moves with "today".
let renderedDay = new Date().toDateString();
window.setInterval(() => {
  const day = new Date().toDateString();
  if (day !== renderedDay) {
    renderedDay = day;
    if (prefs.showExample) examples = exampleSessions(new Date());
    renderStats();
  }
}, 30_000);

// ---------- start ----------
// Phases that ended while the page was closed are recorded silently.
const initial = tick(timer, settings, Date.now(), prefs.label);
if (initial.completions.length > 0) {
  timer = initial.state;
  persistTimer();
  record(initial.completions, false);
}
renderTimer();
renderStats();
window.setInterval(loop, 250);
