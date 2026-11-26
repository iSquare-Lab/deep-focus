import { describe, expect, it } from 'vitest';
import { fieldError } from '../src/settings-dialog';
import { actionForKey, ignoreKey } from '../src/shortcuts';
import { relativeDay, streakText, weekHeading } from '../src/stats-view';
import { createTimer, DEFAULT_SETTINGS, nameSession, pause, start } from '../src/timer';
import { phaseCaption, startLabel, timerTitle } from '../src/timer-view';

const T0 = Date.UTC(2026, 10, 17, 9, 0, 0);
const S = DEFAULT_SETTINGS;

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({
  key: k,
  defaultPrevented: false,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...mods,
});
const free = { inField: false, onControl: false };

describe('shortcuts', () => {
  it('maps keys to actions in either case', () => {
    expect(actionForKey(' ')).toBe('toggle');
    expect(actionForKey('K')).toBe('toggle');
    expect(actionForKey('s')).toBe('skip');
    expect(actionForKey('3')).toBe('long');
    expect(actionForKey(',')).toBe('settings');
    expect(actionForKey('?')).toBe('help');
  });

  it('ignores other keys, including names of built-in properties', () => {
    expect(actionForKey('x')).toBeNull();
    expect(actionForKey('Enter')).toBeNull();
    expect(actionForKey('constructor')).toBeNull();
  });

  it('leaves typing, modified keys and Space on a button alone', () => {
    expect(ignoreKey(key('r'), free)).toBe(false);
    expect(ignoreKey(key('r'), { inField: true, onControl: false })).toBe(true);
    expect(ignoreKey(key('r', { ctrlKey: true }), free)).toBe(true);
    expect(ignoreKey(key(' '), { inField: false, onControl: true })).toBe(true);
    expect(ignoreKey(key('k'), { inField: false, onControl: true })).toBe(false);
  });
});

describe('settings form', () => {
  it('accepts whole numbers in range', () => {
    expect(fieldError('25', 'focusMinutes')).toBeNull();
    expect(fieldError(' 12 ', 'sessionsPerCycle')).toBeNull();
  });

  it('explains what is wrong with an empty, fractional or out-of-range value', () => {
    expect(fieldError('', 'focusMinutes')).toBe('Enter a whole number from 1 to 180.');
    expect(fieldError('2.5', 'shortMinutes')).toBe('Enter a whole number from 1 to 60.');
    expect(fieldError('0', 'longMinutes')).toBe('Enter a whole number from 1 to 90.');
    expect(fieldError('5', 'dailyGoal')).toBe('Enter a whole number from 10 to 960.');
  });
});

describe('timer view text', () => {
  it('says when the timer is paused', () => {
    const running = start(createTimer(S), T0);
    expect(phaseCaption(running)).toBe('Focus');
    expect(phaseCaption(pause(running, T0 + 1000))).toBe('Focus · Paused');
    expect(phaseCaption(pause(start(createTimer(S, 'long'), T0), T0 + 1000))).toBe('Long break · Paused');
  });

  it('labels the start button for each state', () => {
    expect(startLabel(createTimer(S))).toBe('Start focus');
    expect(startLabel(createTimer(S, 'short'))).toBe('Start break');
    const running = start(createTimer(S), T0);
    expect(startLabel(running)).toBe('Pause');
    expect(startLabel(pause(running, T0 + 1000))).toBe('Resume');
  });

  it('puts the countdown in the tab title while running', () => {
    expect(timerTitle(start(createTimer(S), T0), '24:59')).toBe('24:59 · Focus · Deep Focus');
    expect(timerTitle(createTimer(S), '25:00')).toBe('Deep Focus · calm focus timer');
  });
});

describe('naming a session after it started', () => {
  it('names a running session that started without a label', () => {
    const t = start(createTimer(S), T0, '');
    expect(nameSession(t, '  Plan the week ').label).toBe('Plan the week');
  });

  it('does not rename a session that has a label, or an idle timer', () => {
    const t = start(createTimer(S), T0, 'Read');
    expect(nameSession(t, 'Other')).toBe(t);
    const idle = createTimer(S);
    expect(nameSession(idle, 'Other')).toBe(idle);
  });
});

describe('stats view text', () => {
  it('has a friendly empty streak', () => {
    expect(streakText(0, 0)).toEqual({ value: 'No streak yet', detail: 'Focus today to start one' });
    expect(streakText(1, 4)).toEqual({ value: '1 day', detail: 'Best 4 days' });
    expect(streakText(0, 1)).toEqual({ value: '0 days', detail: 'Best 1 day' });
  });

  it('names days and weeks relative to today', () => {
    const today = new Date(2026, 10, 18, 9);
    expect(relativeDay(new Date(2026, 10, 18, 7), today)).toBe('Today');
    expect(relativeDay(new Date(2026, 10, 17, 23), today)).toBe('Yesterday');
    expect(relativeDay(new Date(2026, 10, 12, 10), today)).toBe('Nov 12');
    expect(weekHeading(0)).toBe('This week');
    expect(weekHeading(-1)).toBe('Last week');
    expect(weekHeading(-3)).toBe('Week');
  });
});
