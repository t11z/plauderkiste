import {
  heatOf,
  type KeySum,
  levelOf,
  RATE_MIN_STROKES,
  TREND_WEEKS,
  type TypingWeek,
  trendOf,
  weekBefore,
} from '@plauderkiste/shared';
import { describe, expect, it } from 'vitest';

const week = (date: string, sums: Partial<TypingWeek> = {}): TypingWeek => ({
  week: date,
  strokes: 0,
  deleted: 0,
  activeMs: 0,
  messages: 0,
  soft: 0,
  targetChars: 0,
  targetErrors: 0,
  ...sums,
});

const key = (code: string, char: string, count: number, msEach: number, undone = 0): KeySum => ({
  code,
  char,
  count,
  ms: count * msEach,
  timed: count,
  undone,
});

describe('what the parent area makes of the typing sums', () => {
  it('reads speed as keystrokes per minute of typing and corrections per 100 keystrokes', () => {
    expect(levelOf([week('2026-06-15', { strokes: 300, deleted: 36, activeMs: 10 * 60_000 })])).toEqual({
      speed: 30,
      corrections: 12,
      strokes: 300,
      minutes: 10,
    });
  });

  it('sums the weeks of a period before it divides, so that a busy week weighs more than a quiet one', () => {
    const period = [
      week('2026-06-08', { strokes: 60, deleted: 0, activeMs: 6 * 60_000 }),
      week('2026-06-15', { strokes: 540, deleted: 60, activeMs: 9 * 60_000 }),
    ];
    // 600 keystrokes in 15 minutes, and not the mean of 10 and 60 a minute.
    expect(levelOf(period)).toEqual({ speed: 40, corrections: 10, strokes: 600, minutes: 15 });
  });

  it('names no speed and no corrections for too little typing', () => {
    const few = week('2026-06-15', { strokes: RATE_MIN_STROKES - 1, deleted: 20, activeMs: 5_000 });
    expect(levelOf([few])).toEqual({ speed: null, corrections: null, strokes: 49, minutes: 0 });
    expect(levelOf([])).toEqual({ speed: null, corrections: null, strokes: 0, minutes: 0 });
    // Keystrokes without a time: every one of them was the first after a pause.
    expect(levelOf([week('2026-06-15', { strokes: 80 })]).speed).toBeNull();
  });

  it('steps back by weeks on the calendar, across months, years and changes of the clock', () => {
    expect(weekBefore('2026-06-15')).toBe('2026-06-08');
    expect(weekBefore('2026-06-15', 0)).toBe('2026-06-15');
    expect(weekBefore('2026-01-05', 2)).toBe('2025-12-22');
    expect(weekBefore('2026-03-30', 1)).toBe('2026-03-23');
    expect(weekBefore('2026-06-15', TREND_WEEKS - 1)).toBe('2025-12-22');
  });

  it('lays the weeks out as one slot per week, with empty slots where the child did not type', () => {
    const trend = trendOf(
      [
        week('2026-06-01', { strokes: 100, deleted: 5, activeMs: 4 * 60_000 }),
        week('2026-06-15', { strokes: 20, activeMs: 60_000 }),
      ],
      '2026-06-15',
      4,
    );
    expect(trend).toEqual([
      { week: '2026-05-25', speed: null, corrections: null, strokes: 0, minutes: 0 },
      { week: '2026-06-01', speed: 25, corrections: 5, strokes: 100, minutes: 4 },
      { week: '2026-06-08', speed: null, corrections: null, strokes: 0, minutes: 0 },
      { week: '2026-06-15', speed: null, corrections: null, strokes: 20, minutes: 1 },
    ]);
    expect(trendOf([], '2026-06-15')).toHaveLength(TREND_WEEKS);
  });
});

describe('the picture of the keyboard', () => {
  it('shades each key by the time to get to it, against the child’s own average', () => {
    const { keys, averageMs } = heatOf([
      key('KeyE', 'e', 40, 300),
      key('KeyN', 'n', 20, 400),
      key('KeyA', 'a', 20, 500),
      key('KeyX', 'x', 10, 700),
      key('KeyQ', 'q', 10, 1200),
    ]);
    // 12,000 + 8,000 + 10,000 + 7,000 + 12,000 milliseconds over 100 keystrokes.
    expect(averageMs).toBe(490);
    expect(Object.fromEntries(keys.map((entry) => [entry.char, [entry.ms, entry.step]]))).toEqual({
      e: [300, 0],
      n: [400, 1],
      a: [500, 2],
      x: [700, 3],
      q: [1200, 4],
    });
  });

  it('goes by the character typed most with a key, and counts every character of the key', () => {
    const { keys } = heatOf([
      key('KeyH', 'h', 30, 300),
      // The capital carries the way to the Shift key. It does not make the key look slow.
      key('KeyH', 'H', 6, 900, 2),
      key('KeyE', 'e', 30, 300),
    ]);
    expect(keys.find((entry) => entry.code === 'KeyH')).toEqual({
      code: 'KeyH',
      char: 'h',
      count: 36,
      ms: 300,
      undone: 2,
      step: 2,
    });
  });

  it('gives a key no shade before there are enough keystrokes with a time', () => {
    const rare: KeySum = { code: 'KeyY', char: 'y', count: 6, ms: 4 * 2000, timed: 4, undone: 1 };
    const { keys, averageMs } = heatOf([key('KeyE', 'e', 30, 300), rare]);
    // The rare key is in the picture and does not pull at the average.
    expect(averageMs).toBe(300);
    expect(keys.find((entry) => entry.code === 'KeyY')).toEqual({
      code: 'KeyY',
      char: 'y',
      count: 6,
      ms: null,
      undone: 1,
      step: null,
    });
    expect(heatOf([rare]).averageMs).toBeNull();
    expect(heatOf([])).toEqual({ keys: [], averageMs: null });
  });
});
