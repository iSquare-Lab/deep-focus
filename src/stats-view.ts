/** Draws the week chart, the streak and today cards, and the recent sessions. */
import { make, must } from './dom';
import { formatMinutes, minutesOn, startOfDay, streaks, weekSummary, type Session } from './stats';

const dayFmt = new Intl.DateTimeFormat('en', { weekday: 'short' });
const longDayFmt = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' });
const rangeFmt = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });

/** "Today", "Yesterday" or a short date. */
export function relativeDay(date: Date, today: Date): string {
  const days = Math.round((startOfDay(today).getTime() - startOfDay(date).getTime()) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return rangeFmt.format(date);
}

export function weekHeading(weekOffset: number): string {
  return weekOffset === 0 ? 'This week' : weekOffset === -1 ? 'Last week' : 'Week';
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The streak card's two lines; with no streak yet it invites a first session instead of "Best 0 days". */
export function streakText(current: number, best: number): { value: string; detail: string } {
  if (best === 0) return { value: 'No streak yet', detail: 'Focus today to start one' };
  return { value: plural(current, 'day', 'days'), detail: `Best ${plural(best, 'day', 'days')}` };
}

export interface StatsInput {
  sessions: readonly Session[];
  now: Date;
  weekOffset: number;
  weekStartsOn: 0 | 1;
  dailyGoal: number;
  showExample: boolean;
}

export function createStatsView(): (input: StatsInput) => void {
  const el = {
    weekHeading: must('week-heading', HTMLElement),
    weekRange: must('week-range', HTMLElement),
    nextWeek: must('next-week', HTMLButtonElement),
    exampleChip: must('example-chip', HTMLElement),
    kpiTotal: must('kpi-total', HTMLElement),
    kpiSessions: must('kpi-sessions', HTMLElement),
    kpiAverage: must('kpi-average', HTMLElement),
    bars: must('bars', HTMLOListElement),
    chartEmpty: must('chart-empty', HTMLElement),
    chartEmptyTitle: must('chart-empty-title', HTMLElement),
    goalLine: must('goal-line', HTMLElement),
    goalLabel: must('goal-label', HTMLElement),
    streakValue: must('streak-value', HTMLElement),
    streakBest: must('streak-best', HTMLElement),
    todayValue: must('today-value', HTMLElement),
    todayGoal: must('today-goal', HTMLElement),
    goalFill: must('goal-fill', SVGCircleElement),
    recent: must('recent', HTMLOListElement),
  };
  const goalCircumference = 2 * Math.PI * 18;
  el.goalFill.style.strokeDasharray = `${goalCircumference}`;

  return ({ sessions, now, weekOffset, weekStartsOn, dailyGoal, showExample }) => {
    const week = weekSummary(sessions, now, weekStartsOn, weekOffset);

    el.weekHeading.textContent = weekHeading(weekOffset);
    el.weekRange.textContent = `${rangeFmt.format(week.start)} – ${rangeFmt.format(week.end)}`;
    el.nextWeek.disabled = weekOffset >= 0;
    el.exampleChip.hidden = !showExample;

    // Average over the days of the week that have started.
    const elapsedDays = weekOffset === 0 ? week.days.filter((d) => d.date.getTime() <= now.getTime()).length : 7;
    el.kpiTotal.textContent = formatMinutes(week.totalMinutes);
    el.kpiSessions.textContent = String(week.totalSessions);
    el.kpiAverage.textContent = formatMinutes(week.totalMinutes / Math.max(1, elapsedDays));

    // The week before is drawn faintly behind each bar for comparison.
    const previous = weekSummary(sessions, now, weekStartsOn, weekOffset - 1);
    const maxDay = Math.max(dailyGoal, ...week.days.map((d) => d.minutes), ...previous.days.map((d) => d.minutes));
    const scale = maxDay * 1.2;
    el.goalLine.style.bottom = `${(dailyGoal / scale) * 100}%`;
    el.goalLabel.textContent = `Daily goal ${formatMinutes(dailyGoal)}`;

    const empty = week.totalMinutes === 0;
    el.chartEmpty.hidden = !empty;
    el.chartEmpty.parentElement?.classList.toggle('is-empty', empty);
    el.chartEmptyTitle.textContent =
      weekOffset === 0 ? 'No focus time this week yet' : 'No focus time this week';

    const todayKey = week.days.find((d) => d.date.toDateString() === now.toDateString())?.key;
    el.bars.replaceChildren();
    week.days.forEach((day, i) => {
      const before = previous.days[i].minutes;
      const li = make('li', 'bar');
      if (day.key === todayKey) li.classList.add('is-today');
      if (day.date.getTime() > now.getTime()) li.classList.add('is-future');
      if (day.minutes >= dailyGoal) li.classList.add('met');
      const sessionsText = day.sessions ? `, ${plural(day.sessions, 'session', 'sessions')}` : '';
      const sr = make(
        'span',
        'visually-hidden',
        `${longDayFmt.format(day.date)}: ${day.minutes ? formatMinutes(day.minutes) : 'no focus time'}${sessionsText}; a week earlier ${before ? formatMinutes(before) : 'none'}`,
      );
      const track = make('span', 'bar-track');
      track.setAttribute('aria-hidden', 'true');
      track.style.setProperty('--h', `${(day.minutes / scale) * 100}%`);
      track.style.setProperty('--g', `${(before / scale) * 100}%`);
      const value = make('span', 'bar-value', day.minutes ? formatMinutes(day.minutes) : '');
      track.append(make('span', 'bar-ghost'), make('span', 'bar-fill'), value);
      const label = make('span', 'bar-day', dayFmt.format(day.date));
      label.setAttribute('aria-hidden', 'true');
      li.append(sr, track, label);
      el.bars.appendChild(li);
    });

    const { current, best } = streaks(sessions, now);
    const streak = streakText(current, best);
    el.streakValue.textContent = streak.value;
    el.streakBest.textContent = streak.detail;

    const today = minutesOn(sessions, now);
    el.todayValue.textContent = formatMinutes(today);
    el.todayGoal.textContent = `of ${formatMinutes(dailyGoal)} goal`;
    el.goalFill.style.strokeDashoffset = `${goalCircumference * (1 - Math.min(1, today / dailyGoal))}`;

    el.recent.replaceChildren();
    const recent = sessions.toSorted((a, b) => b.end - a.end).slice(0, 4);
    if (recent.length === 0) {
      el.recent.appendChild(make('li', 'recent-empty', 'No sessions yet. Start a focus session and it will appear here.'));
    }
    for (const s of recent) {
      const li = make('li');
      const dot = make('span', 'recent-dot');
      dot.setAttribute('aria-hidden', 'true');
      const text = make('span', 'recent-text');
      const when = new Date(s.end);
      text.append(
        make('span', 'recent-label', s.label || 'Focus session'),
        make('span', 'subtle', `${relativeDay(when, now)}, ${timeFmt.format(when)}`),
      );
      li.append(dot, text, make('span', 'recent-mins', formatMinutes(s.minutes)));
      el.recent.appendChild(li);
    }
  };
}
