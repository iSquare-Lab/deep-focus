import '@fontsource-variable/manrope';
import './styles/index.css';
import { chime, setAmbient, tap, unlockAudio, type AmbientKind } from './audio';
import { exampleSessions } from './example';
import { icons } from './icons';
import {
  formatMinutes,
  minutesOn,
  restoreSessions,
  streaks,
  weekSummary,
  type Session,
} from './stats';
import { loadJSON, loadString, saveJSON, saveString } from './storage';
import {
  applySettings,
  createTimer,
  formatClock,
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
  type Completion,
  type Phase,
  type TimerSettings,
  type TimerState,
} from './timer';

const KEY = {
  settings: 'deep-focus:settings',
  timer: 'deep-focus:timer',
  history: 'deep-focus:history',
  prefs: 'deep-focus:prefs',
  theme: 'deep-focus:theme',
};

interface Prefs {
  showExample: boolean;
  label: string;
  ambientVolume: number;
  chimeVolume: number;
  muted: boolean;
  dailyGoal: number;
  weekStartsOn: 0 | 1;
}

const DEFAULT_PREFS: Prefs = {
  showExample: true,
  label: '',
  ambientVolume: 50,
  chimeVolume: 70,
  muted: false,
  dailyGoal: 120,
  weekStartsOn: 1,
};

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

function restorePrefs(raw: unknown): Prefs {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    showExample: typeof r.showExample === 'boolean' ? r.showExample : DEFAULT_PREFS.showExample,
    label: typeof r.label === 'string' ? r.label.slice(0, 80) : '',
    ambientVolume: num(r.ambientVolume, 0, 100, DEFAULT_PREFS.ambientVolume),
    chimeVolume: num(r.chimeVolume, 0, 100, DEFAULT_PREFS.chimeVolume),
    muted: typeof r.muted === 'boolean' ? r.muted : false,
    dailyGoal: num(r.dailyGoal, 10, 960, DEFAULT_PREFS.dailyGoal),
    weekStartsOn: r.weekStartsOn === 0 ? 0 : 1,
  };
}

const PHASE_NAME: Record<Phase, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };
const AMBIENTS: AmbientKind[] = ['off', 'brown', 'rain', 'waves'];

// ---------- state ----------
let settings: TimerSettings = normaliseSettings(loadJSON(KEY.settings) as Partial<TimerSettings> | null);
const prefs: Prefs = restorePrefs(loadJSON(KEY.prefs));
let history: Session[] = restoreSessions(loadJSON(KEY.history));
let timer: TimerState =
  restoreTimer(loadJSON(KEY.timer), settings, Date.now()) ?? createTimer(settings, 'focus', prefs.showExample ? 2 : 0);
let ambient: AmbientKind = 'off';
let weekOffset = 0;
let examples: Session[] = prefs.showExample ? exampleSessions(new Date()) : [];
let titleFlash: number | null = null;

const allSessions = () => (prefs.showExample ? [...examples, ...history] : history);

// ---------- elements ----------
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = {
  time: $('time'),
  phaseLabel: $('phase-label'),
  cycle: $('cycle'),
  dots: $('dots'),
  progress: document.getElementById('ring-progress') as unknown as SVGCircleElement,
  knob: document.getElementById('ring-knob') as unknown as SVGCircleElement,
  ticks: document.getElementById('ring-ticks') as unknown as SVGGElement,
  start: $<HTMLButtonElement>('start-btn'),
  startText: $('start-text'),
  reset: $<HTMLButtonElement>('reset-btn'),
  skip: $<HTMLButtonElement>('skip-btn'),
  task: $<HTMLInputElement>('task-input'),
  volume: $<HTMLInputElement>('ambient-volume'),
  theme: $<HTMLButtonElement>('theme-btn'),
  weekHeading: $('week-heading'),
  weekRange: $('week-range'),
  prevWeek: $<HTMLButtonElement>('prev-week'),
  nextWeek: $<HTMLButtonElement>('next-week'),
  exampleChip: $('example-chip'),
  clearExample: $<HTMLButtonElement>('clear-example'),
  kpiTotal: $('kpi-total'),
  kpiSessions: $('kpi-sessions'),
  kpiAverage: $('kpi-average'),
  bars: $('bars'),
  goalLine: $('goal-line'),
  goalLabel: $('goal-label'),
  streakValue: $('streak-value'),
  streakBest: $('streak-best'),
  todayValue: $('today-value'),
  todayGoal: $('today-goal'),
  goalFill: document.getElementById('goal-fill') as unknown as SVGCircleElement,
  recent: $('recent'),
  live: $('live'),
  settingsDialog: $<HTMLDialogElement>('settings-dialog'),
  settingsForm: $<HTMLFormElement>('settings-form'),
  shortcutsDialog: $<HTMLDialogElement>('shortcuts-dialog'),
};

for (const node of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  const name = node.dataset.icon as keyof typeof icons;
  if (icons[name]) node.insertAdjacentHTML('afterbegin', icons[name]);
}

// ---------- persistence ----------
const persistTimer = () => saveJSON(KEY.timer, timer);
const persistPrefs = () => saveJSON(KEY.prefs, prefs);
const persistHistory = () => saveJSON(KEY.history, history.slice(-5000));

// ---------- theme ----------
function effectiveTheme(): 'light' | 'dark' {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'light' || forced === 'dark') return forced;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function renderTheme(): void {
  const dark = effectiveTheme() === 'dark';
  el.theme.innerHTML = dark ? icons.sun : icons.moon;
  el.theme.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  const meta = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  meta.forEach((m) => {
    m.content = dark ? '#0d1220' : '#f4f2ee';
    m.removeAttribute('media');
  });
}

function toggleTheme(): void {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  saveString(KEY.theme, next);
  renderTheme();
}

// ---------- ring ----------
const RADIUS = 134;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
el.progress.style.strokeDasharray = `${CIRCUMFERENCE}`;

(function drawTicks() {
  const ns = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r1 = major ? 145 : 147.5;
    const r2 = 153;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', String(160 + r1 * Math.sin(angle)));
    line.setAttribute('y1', String(160 - r1 * Math.cos(angle)));
    line.setAttribute('x2', String(160 + r2 * Math.sin(angle)));
    line.setAttribute('y2', String(160 - r2 * Math.cos(angle)));
    if (major) line.setAttribute('class', 'major');
    el.ticks.appendChild(line);
  }
})();

// ---------- rendering ----------
let lastDotsKey = '';

function renderTimer(now: number): void {
  const left = remainingMs(timer, now);
  const p = progress(timer, now);
  const clock = formatClock(left);
  el.time.textContent = clock;
  el.phaseLabel.textContent = PHASE_NAME[timer.phase];
  document.body.dataset.phase = timer.phase;
  document.body.dataset.status = timer.status;

  el.progress.style.strokeDashoffset = `${CIRCUMFERENCE * p}`;
  const angle = (1 - p) * Math.PI * 2;
  el.knob.setAttribute('cx', (160 + RADIUS * Math.sin(angle)).toFixed(2));
  el.knob.setAttribute('cy', (160 - RADIUS * Math.cos(angle)).toFixed(2));

  const n = settings.sessionsPerCycle;
  el.cycle.textContent =
    timer.phase === 'focus'
      ? `Session ${sessionNumber(timer, settings)} of ${n}`
      : timer.phase === 'long'
        ? 'Cycle complete'
        : `${timer.completedInCycle} of ${n} done`;

  const dotsKey = `${timer.phase}:${timer.completedInCycle}:${n}`;
  if (dotsKey !== lastDotsKey) {
    lastDotsKey = dotsKey;
    el.dots.replaceChildren();
    for (let i = 0; i < n; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      if (i < timer.completedInCycle) dot.classList.add('done');
      else if (i === timer.completedInCycle && timer.phase === 'focus') dot.classList.add('current');
      el.dots.appendChild(dot);
    }
  }

  const running = timer.status === 'running';
  const fresh = timer.status === 'idle';
  el.start.querySelector('.start-icon')!.innerHTML = running ? icons.pause : icons.play;
  el.startText.textContent = running
    ? 'Pause'
    : fresh
      ? timer.phase === 'focus'
        ? 'Start focus'
        : 'Start break'
      : 'Resume';
  el.start.setAttribute('aria-keyshortcuts', 'Space');

  for (const tab of document.querySelectorAll<HTMLButtonElement>('.phase-tab')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.phase === timer.phase));
  }

  if (titleFlash === null) {
    document.title =
      timer.status === 'running'
        ? `${clock} · ${PHASE_NAME[timer.phase]} · Deep Focus`
        : timer.status === 'paused'
          ? `Paused ${clock} · Deep Focus`
          : 'Deep Focus · calm focus timer';
  }
}

const dayFmt = new Intl.DateTimeFormat('en', { weekday: 'short' });
const longDayFmt = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' });
const rangeFmt = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function relativeDay(date: Date, today: Date): string {
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = Math.round((b - a) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return rangeFmt.format(date);
}

function renderStats(): void {
  const now = new Date();
  const sessions = allSessions();
  const week = weekSummary(sessions, now, prefs.weekStartsOn, weekOffset);

  el.weekHeading.textContent = weekOffset === 0 ? 'This week' : weekOffset === -1 ? 'Last week' : 'Week';
  el.weekRange.textContent = `${rangeFmt.format(week.start)} – ${rangeFmt.format(week.end)}`;
  el.nextWeek.disabled = weekOffset >= 0;
  el.exampleChip.hidden = !prefs.showExample;

  // Average over the days of the week that have started.
  const elapsedDays = weekOffset === 0 ? week.days.filter((d) => d.date.getTime() <= now.getTime()).length : 7;
  el.kpiTotal.textContent = formatMinutes(week.totalMinutes);
  el.kpiSessions.textContent = String(week.totalSessions);
  el.kpiAverage.textContent = formatMinutes(week.totalMinutes / Math.max(1, elapsedDays));

  // The week before is drawn faintly behind each bar for comparison.
  const previous = weekSummary(sessions, now, prefs.weekStartsOn, weekOffset - 1);
  const maxDay = Math.max(
    prefs.dailyGoal,
    ...week.days.map((d) => d.minutes),
    ...previous.days.map((d) => d.minutes),
  );
  const scale = maxDay * 1.2;
  el.goalLine.style.bottom = `${(prefs.dailyGoal / scale) * 100}%`;
  el.goalLabel.textContent = `Daily goal ${formatMinutes(prefs.dailyGoal)}`;

  const todayKey = week.days.find((d) => d.date.toDateString() === now.toDateString())?.key;
  el.bars.replaceChildren();
  week.days.forEach((day, i) => {
    const before = previous.days[i].minutes;
    const li = make('li', 'bar');
    if (day.key === todayKey) li.classList.add('is-today');
    if (day.date.getTime() > now.getTime()) li.classList.add('is-future');
    if (day.minutes >= prefs.dailyGoal) li.classList.add('met');
    const sr = make(
      'span',
      'visually-hidden',
      `${longDayFmt.format(day.date)}: ${day.minutes ? formatMinutes(day.minutes) : 'no focus time'}${
        day.sessions ? `, ${day.sessions} ${day.sessions === 1 ? 'session' : 'sessions'}` : ''
      }; a week earlier ${before ? formatMinutes(before) : 'none'}`,
    );
    const track = make('span', 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    track.style.setProperty('--h', `${(day.minutes / scale) * 100}%`);
    track.style.setProperty('--g', `${(before / scale) * 100}%`);
    const ghost = make('span', 'bar-ghost');
    const fill = make('span', 'bar-fill');
    const value = make('span', 'bar-value', day.minutes ? formatMinutes(day.minutes) : '');
    track.append(ghost, fill, value);
    const label = make('span', 'bar-day', dayFmt.format(day.date));
    label.setAttribute('aria-hidden', 'true');
    li.append(sr, track, label);
    el.bars.appendChild(li);
  });

  const { current, best } = streaks(sessions, now);
  el.streakValue.textContent = `${current} ${current === 1 ? 'day' : 'days'}`;
  el.streakBest.textContent = `Best ${best} ${best === 1 ? 'day' : 'days'}`;

  const today = minutesOn(sessions, now);
  el.todayValue.textContent = formatMinutes(today);
  el.todayGoal.textContent = `of ${formatMinutes(prefs.dailyGoal)} goal`;
  const c = 2 * Math.PI * 18;
  el.goalFill.style.strokeDasharray = `${c}`;
  el.goalFill.style.strokeDashoffset = `${c * (1 - Math.min(1, today / prefs.dailyGoal))}`;

  el.recent.replaceChildren();
  const recent = sessions.toSorted((a, b) => b.end - a.end).slice(0, 4);
  if (recent.length === 0) {
    const empty = make('li', 'recent-empty', 'No sessions yet. Start a focus session and it will appear here.');
    el.recent.appendChild(empty);
  }
  for (const s of recent) {
    const li = make('li');
    const dot = make('span', 'recent-dot');
    dot.setAttribute('aria-hidden', 'true');
    const text = make('span', 'recent-text');
    text.append(make('span', 'recent-label', s.label || 'Focus session'));
    const when = new Date(s.end);
    text.append(make('span', 'subtle', `${relativeDay(when, now)}, ${timeFmt.format(when)}`));
    const mins = make('span', 'recent-mins', formatMinutes(s.minutes));
    li.append(dot, text, mins);
    el.recent.appendChild(li);
  }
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
  let focusDone = false;
  for (const c of completions) {
    if (c.phase === 'focus') {
      history.push({ end: c.endedAt, minutes: c.minutes, label: c.label });
      focusDone = true;
    }
  }
  persistHistory();
  renderStats();
  const last = completions[completions.length - 1];
  const message =
    last.phase === 'focus'
      ? `Focus session complete. Time for a ${timer.phase === 'long' ? 'long' : 'short'} break.`
      : 'Break over. Ready to focus.';
  if (audible) {
    chime(chimeVolume(), last.phase === 'focus' ? 'break' : 'focus');
    announce(message);
    flashTitle(last.phase === 'focus' ? 'Time for a break · Deep Focus' : 'Back to focus · Deep Focus');
  }
  if (focusDone && audible) {
    document.body.classList.add('celebrate');
    window.setTimeout(() => document.body.classList.remove('celebrate'), 1600);
  }
}

function loop(): void {
  const now = Date.now();
  const result = tick(timer, settings, now, prefs.label);
  if (result.completions.length > 0) {
    timer = result.state;
    persistTimer();
    record(result.completions, true);
  }
  renderTimer(now);
}

function update(next: TimerState, sound?: 'up' | 'down'): void {
  timer = next;
  persistTimer();
  stopFlash();
  if (sound) tap(chimeVolume(), sound === 'up');
  renderTimer(Date.now());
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
  ambient = kind;
  setAmbient(kind, prefs.ambientVolume / 100);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-ambient]')) {
    b.setAttribute('aria-pressed', String(b.dataset.ambient === kind));
  }
}

// ---------- settings dialog ----------
function openSettings(): void {
  const f = el.settingsForm.elements;
  const set = (name: string, value: string | boolean) => {
    const input = f.namedItem(name) as HTMLInputElement | HTMLSelectElement;
    if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = Boolean(value);
    else input.value = String(value);
  };
  set('focusMinutes', String(settings.focusMinutes));
  set('shortMinutes', String(settings.shortMinutes));
  set('longMinutes', String(settings.longMinutes));
  set('sessionsPerCycle', String(settings.sessionsPerCycle));
  set('autoStartBreaks', settings.autoStartBreaks);
  set('autoStartFocus', settings.autoStartFocus);
  set('dailyGoal', String(prefs.dailyGoal));
  set('weekStartsOn', String(prefs.weekStartsOn));
  set('chimeVolume', String(prefs.chimeVolume));
  el.settingsDialog.showModal();
}

for (const button of document.querySelectorAll<HTMLButtonElement>('dialog [data-close]')) {
  button.addEventListener('click', () => button.closest('dialog')?.close());
}

// Only "Save" submits (Enter in a field saves too); the form's method="dialog" then closes it.
el.settingsForm.addEventListener('submit', () => {
  const data = new FormData(el.settingsForm);
  const n = (name: string) => Number(data.get(name));
  settings = normaliseSettings({
    focusMinutes: n('focusMinutes'),
    shortMinutes: n('shortMinutes'),
    longMinutes: n('longMinutes'),
    sessionsPerCycle: n('sessionsPerCycle'),
    autoStartBreaks: data.get('autoStartBreaks') === 'on',
    autoStartFocus: data.get('autoStartFocus') === 'on',
  });
  saveJSON(KEY.settings, settings);
  const restored = restorePrefs({
    ...prefs,
    dailyGoal: n('dailyGoal'),
    weekStartsOn: n('weekStartsOn'),
    chimeVolume: n('chimeVolume'),
  });
  Object.assign(prefs, restored);
  persistPrefs();
  timer = applySettings(timer, settings);
  persistTimer();
  lastDotsKey = '';
  renderTimer(Date.now());
  renderStats();
  announce('Settings saved.');
});

// ---------- events ----------
el.start.addEventListener('click', toggleTimer);
el.reset.addEventListener('click', resetTimer);
el.skip.addEventListener('click', skipPhase);
el.theme.addEventListener('click', toggleTheme);
$('settings-btn').addEventListener('click', openSettings);
$('shortcuts-btn').addEventListener('click', () => el.shortcutsDialog.showModal());

for (const tab of document.querySelectorAll<HTMLButtonElement>('.phase-tab')) {
  tab.addEventListener('click', () => choosePhase(tab.dataset.phase as Phase));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-ambient]')) {
  b.addEventListener('click', () => {
    unlockAudio();
    chooseAmbient(b.dataset.ambient as AmbientKind);
  });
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
    lastDotsKey = '';
  }
  renderStats();
  renderTimer(Date.now());
  el.prevWeek.focus();
  announce('Example data cleared.');
});

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  if (el.settingsDialog.open || el.shortcutsDialog.open) return;
  const target = e.target as HTMLElement | null;
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
  const onControl = Boolean(target?.closest('button, a'));
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  switch (key) {
    case ' ':
      if (onControl) return;
      e.preventDefault();
      toggleTimer();
      break;
    case 'k':
      toggleTimer();
      break;
    case 'r':
      resetTimer();
      break;
    case 's':
      skipPhase();
      break;
    case '1':
      choosePhase('focus');
      break;
    case '2':
      choosePhase('short');
      break;
    case '3':
      choosePhase('long');
      break;
    case 't':
      e.preventDefault();
      el.task.focus();
      el.task.select();
      break;
    case 'n': {
      unlockAudio();
      const next = AMBIENTS[(AMBIENTS.indexOf(ambient) + 1) % AMBIENTS.length];
      chooseAmbient(next);
      announce(next === 'off' ? 'Ambient sound off.' : `Ambient sound: ${next}.`);
      break;
    }
    case 'm':
      prefs.muted = !prefs.muted;
      persistPrefs();
      announce(prefs.muted ? 'Chime muted.' : 'Chime on.');
      break;
    case 'd':
      toggleTheme();
      break;
    case ',':
      e.preventDefault();
      openSettings();
      break;
    case '?':
      e.preventDefault();
      el.shortcutsDialog.showModal();
      break;
    default:
  }
});

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderTheme);
window.addEventListener('storage', (e) => {
  if (e.key === KEY.history) {
    history = restoreSessions(loadJSON(KEY.history));
    renderStats();
  }
});

// Refresh the stats when the day changes (midnight) or when the example "today" drifts.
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
const theme = loadString(KEY.theme);
if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
renderTheme();

// Phases that ended while the page was closed are recorded silently.
const initial = tick(timer, settings, Date.now(), prefs.label);
if (initial.completions.length > 0) {
  timer = initial.state;
  persistTimer();
  record(initial.completions, false);
}
renderTimer(Date.now());
renderStats();
window.setInterval(loop, 250);
