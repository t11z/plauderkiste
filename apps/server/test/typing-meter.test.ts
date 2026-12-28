import { TYPING_KEYS_MAX, TYPING_PAUSE_MS, TypingMeter } from '@plauderkiste/shared';
import { typingSumsInput } from '@plauderkiste/shared/schemas';
import { describe, expect, it } from 'vitest';

/** A physical keyboard: every key that puts a character into the box is followed by that character. */
function keyboard(meter: TypingMeter) {
  let at = 1000;
  const board = {
    /** Presses a key after the given pause and lets the box report the character. */
    type(code: string, char: string, after = 200) {
      at += after;
      meter.keyDown({ code, key: char, repeat: false, shortcut: false, at });
      meter.inserted(char);
      return board;
    },
    press(key: string, after = 200, options: { code?: string; repeat?: boolean; shortcut?: boolean } = {}) {
      at += after;
      meter.keyDown({
        code: options.code ?? key,
        key,
        repeat: options.repeat ?? false,
        shortcut: options.shortcut ?? false,
        at,
      });
      return board;
    },
    word(text: string, after = 200) {
      for (const char of text) board.type(/\p{L}/u.test(char) ? `Key${char.toUpperCase()}` : 'Space', char, after);
      return board;
    },
  };
  return board;
}

const keyOf = (meter: TypingMeter, char: string) => meter.sums().keys.find((key) => key.char === char);

describe('the meter at the input box', () => {
  it('sums up keystrokes, typing time and each key, and keeps no order', () => {
    const meter = new TypingMeter();
    keyboard(meter).word('hallo');
    const sums = meter.sums();
    expect(sums).toMatchObject({ strokes: 5, deleted: 0, soft: 0, activeMs: 800 });
    // The first key of a message has no time: nothing came before it.
    expect(keyOf(meter, 'h')).toEqual({ code: 'KeyH', char: 'h', count: 1, ms: 0, timed: 0, undone: 0 });
    expect(keyOf(meter, 'l')).toEqual({ code: 'KeyL', char: 'l', count: 2, ms: 400, timed: 2, undone: 0 });
    // Sorted, the keys say nothing about the word they made.
    expect(
      sums.keys
        .map((key) => key.char)
        .sort()
        .join(''),
    ).toBe('ahlo');
    expect(JSON.stringify(sums)).not.toContain('hallo');
  });

  it('tells the physical key from the character it produced', () => {
    const meter = new TypingMeter();
    keyboard(meter).type('KeyA', 'a').type('KeyA', 'A').type('Semicolon', 'ö').type('Digit1', '!');
    expect(meter.sums().keys.map((key) => `${key.code} ${key.char}`)).toEqual([
      'KeyA a',
      'KeyA A',
      'Semicolon ö',
      'Digit1 !',
    ]);
  });

  it('leaves a pause out of the typing time and out of the time of the key that follows it', () => {
    const meter = new TypingMeter();
    keyboard(meter)
      .type('KeyI', 'i')
      .type('KeyC', 'c', 300)
      .type('KeyH', 'h', TYPING_PAUSE_MS + 1);
    expect(meter.sums().activeMs).toBe(300);
    expect(keyOf(meter, 'h')).toMatchObject({ count: 1, timed: 0, ms: 0 });
    // A gap of exactly the limit still is typing.
    const again = new TypingMeter();
    keyboard(again).type('KeyA', 'a').type('KeyB', 'b', TYPING_PAUSE_MS);
    expect(again.sums().activeMs).toBe(TYPING_PAUSE_MS);
  });

  it('counts a character as taken back only when the very next keystroke deletes it', () => {
    const meter = new TypingMeter();
    keyboard(meter).word('hund').press('Backspace').press('Backspace').press('Backspace').word('se');
    const sums = meter.sums();
    expect(sums.deleted).toBe(3);
    // Deleting is typing too: its time counts.
    expect(sums.activeMs).toBe(8 * 200);
    expect(keyOf(meter, 'd')?.undone).toBe(1);
    // The two before it were deleted as well, but to say something else, not because a finger slipped.
    expect(keyOf(meter, 'n')?.undone).toBe(0);
    expect(keyOf(meter, 'u')?.undone).toBe(0);
    expect(sums.strokes).toBe(6);
  });

  it('counts a key that is held down once', () => {
    const meter = new TypingMeter();
    const board = keyboard(meter).type('KeyA', 'a');
    for (let repeat = 0; repeat < 20; repeat += 1) {
      board.press('a', 30, { code: 'KeyA', repeat: true });
      meter.inserted('a');
    }
    expect(meter.sums().strokes).toBe(1);
    expect(keyOf(meter, 'a')?.count).toBe(1);
  });

  it('ignores shortcuts and keys that put nothing into the box', () => {
    const meter = new TypingMeter();
    keyboard(meter)
      .press('a', 200, { code: 'KeyA', shortcut: true })
      .press('Shift', 200, { code: 'ShiftLeft' })
      .press('ArrowLeft')
      .press('Enter');
    meter.inserted(null);
    expect(meter.sums()).toEqual({ strokes: 0, deleted: 0, activeMs: 0, soft: 0, keys: [] });
  });

  it('counts no time for a key that put nothing into a box that is full', () => {
    const meter = new TypingMeter();
    const board = keyboard(meter).word('ab');
    // The box takes no more: the keys go down, and no character follows.
    for (let press = 0; press < 30; press += 1) board.press('x', 200, { code: 'KeyX' });
    expect(meter.sums()).toMatchObject({ strokes: 2, activeMs: 200 });
    expect(keyOf(meter, 'x')).toBeUndefined();
  });

  it('takes a letter with an accent typed through a dead key as that letter', () => {
    const meter = new TypingMeter();
    const board = keyboard(meter).type('KeyC', 'c').type('KeyA', 'a').type('KeyF', 'f');
    board.press('Dead', 300, { code: 'Equal' });
    // The box shows the accent while it waits for its letter.
    meter.inserted('´');
    board.type('KeyE', 'é', 250);
    expect(meter.sums().strokes).toBe(4);
    expect(keyOf(meter, 'é')).toMatchObject({ code: 'KeyE', count: 1, timed: 1, ms: 550 });
    expect(keyOf(meter, '´')).toBeUndefined();
  });

  it('counts what an on-screen keyboard puts in apart, and none of it as a keystroke', () => {
    const meter = new TypingMeter();
    const board = keyboard(meter);
    for (const char of 'hallo') {
      board.press('Unidentified', 150, { code: '' });
      meter.inserted(char);
    }
    expect(meter.sums()).toEqual({ strokes: 0, deleted: 0, activeMs: 0, soft: 5, keys: [] });
  });

  it('starts at zero for the next message, and goes on counting until then', () => {
    const meter = new TypingMeter();
    const board = keyboard(meter).word('ja');
    expect(meter.sums().strokes).toBe(2);
    // The message did not go out: what is typed now belongs to the same one.
    board.word('wohl');
    expect(meter.sums().strokes).toBe(6);
    meter.reset();
    expect(meter.sums()).toEqual({ strokes: 0, deleted: 0, activeMs: 0, soft: 0, keys: [] });
    board.type('KeyN', 'n');
    // No time is carried over from the message before.
    expect(meter.sums()).toMatchObject({ strokes: 1, activeMs: 0 });
  });

  it('hands over whole milliseconds, though a browser clock counts in fractions', () => {
    const meter = new TypingMeter();
    // The pauses a browser reports between two keys: its clock is finer than a millisecond.
    keyboard(meter).word('hallo du', 187.30000000447035);
    const sums = meter.sums();
    expect(sums.activeMs).toBe(1311);
    expect(keyOf(meter, 'l')?.ms).toBe(375);
    for (const key of sums.keys) expect(Number.isInteger(key.ms)).toBe(true);
    // What the meter sends is what the server accepts: sums it turned away would be lost without a word.
    expect(typingSumsInput.safeParse(sums).success).toBe(true);
    expect(typingSumsInput.safeParse({ ...sums, activeMs: 1311.1 }).success).toBe(false);
  });

  it('names no more keys than a keyboard can have', () => {
    const meter = new TypingMeter();
    const board = keyboard(meter);
    for (let index = 0; index < TYPING_KEYS_MAX + 30; index += 1)
      board.type(`Key${index}`, String.fromCodePoint(0x4e00 + index));
    expect(meter.sums().keys).toHaveLength(TYPING_KEYS_MAX);
    expect(meter.sums().strokes).toBe(TYPING_KEYS_MAX);
  });
});
