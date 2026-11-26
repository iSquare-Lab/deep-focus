/** Draws the timer card: the ring, clock, cycle dots, start button and phase tabs. */
import { must } from './dom';
import { icons } from './icons';
import {
  formatClock,
  progress,
  remainingMs,
  sessionNumber,
  type Phase,
  type TimerSettings,
  type TimerState,
} from './timer';

export const PHASE_NAME: Record<Phase, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };

const RADIUS = 134;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** The ring's minute ticks: 60 around the dial, every fifth one longer. */
function drawTicks(group: SVGGElement): void {
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r1 = major ? 145 : 147.5;
    const r2 = 153;
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', String(160 + r1 * Math.sin(angle)));
    line.setAttribute('y1', String(160 - r1 * Math.cos(angle)));
    line.setAttribute('x2', String(160 + r2 * Math.sin(angle)));
    line.setAttribute('y2', String(160 - r2 * Math.cos(angle)));
    if (major) line.setAttribute('class', 'major');
    group.appendChild(line);
  }
}

/** What the ring says above the clock: the phase, and that it is paused when it is. */
export function phaseCaption(timer: TimerState): string {
  return timer.status === 'paused' ? `${PHASE_NAME[timer.phase]} · Paused` : PHASE_NAME[timer.phase];
}

/** The tab title: a live countdown while running, so the time shows in a background tab. */
export function timerTitle(timer: TimerState, clock: string): string {
  if (timer.status === 'running') return `${clock} · ${PHASE_NAME[timer.phase]} · Deep Focus`;
  if (timer.status === 'paused') return `Paused ${clock} · Deep Focus`;
  return 'Deep Focus · calm focus timer';
}

export function startLabel(timer: TimerState): string {
  if (timer.status === 'running') return 'Pause';
  if (timer.status === 'paused') return 'Resume';
  return timer.phase === 'focus' ? 'Start focus' : 'Start break';
}

export interface TimerView {
  render(timer: TimerState, settings: TimerSettings, now: number, setTitle: boolean): void;
  /** Rebuild the cycle dots on the next render (after the settings change). */
  invalidate(): void;
}

export function createTimerView(): TimerView {
  const el = {
    time: must('time', HTMLElement),
    phaseLabel: must('phase-label', HTMLElement),
    cycle: must('cycle', HTMLElement),
    dots: must('dots', HTMLElement),
    progress: must('ring-progress', SVGCircleElement),
    knob: must('ring-knob', SVGCircleElement),
    start: must('start-btn', HTMLButtonElement),
    startIcon: must('start-icon', HTMLElement),
    startText: must('start-text', HTMLElement),
    tabs: [...document.querySelectorAll<HTMLButtonElement>('.phase-tab')],
  };
  drawTicks(must('ring-ticks', SVGGElement));
  el.progress.style.strokeDasharray = `${CIRCUMFERENCE}`;

  let dotsKey = '';
  let running: boolean | null = null;

  function renderDots(timer: TimerState, perCycle: number): void {
    const key = `${timer.phase}:${timer.completedInCycle}:${perCycle}`;
    if (key === dotsKey) return;
    dotsKey = key;
    el.dots.replaceChildren();
    for (let i = 0; i < perCycle; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      if (i < timer.completedInCycle) dot.classList.add('done');
      else if (i === timer.completedInCycle && timer.phase === 'focus') dot.classList.add('current');
      el.dots.appendChild(dot);
    }
  }

  return {
    invalidate() {
      dotsKey = '';
    },
    render(timer, settings, now, setTitle) {
      const clock = formatClock(remainingMs(timer, now));
      const p = progress(timer, now);
      el.time.textContent = clock;
      el.phaseLabel.textContent = phaseCaption(timer);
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
      renderDots(timer, n);

      const isRunning = timer.status === 'running';
      if (isRunning !== running) {
        running = isRunning;
        el.startIcon.innerHTML = isRunning ? icons.pause : icons.play;
      }
      el.startText.textContent = startLabel(timer);
      for (const tab of el.tabs) tab.setAttribute('aria-pressed', String(tab.dataset.phase === timer.phase));
      if (setTitle) document.title = timerTitle(timer, clock);
    },
  };
}
