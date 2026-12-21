/**
 * Typing measurement at the input box (specification section 9). The browser measures while the
 * child writes and forms the sums of one message itself. Only these sums travel to the server:
 * no order of keys, no time of a single keystroke, no log.
 */

/** A gap longer than this is thinking and not typing: it counts neither as typing time nor against a key. */
export const TYPING_PAUSE_MS = 4000;
/** How many different keys the sums of one message may name. */
export const TYPING_KEYS_MAX = 120;

/** One key in the sums of a message: the physical key, and the character it put into the box. */
export type KeySum = {
  /** The physical key as the browser names it, whatever the layout prints on it: "KeyA", "Digit1", "Semicolon". */
  code: string;
  char: string;
  count: number;
  /** The time it took to get to this key, summed over the keystrokes that have one. */
  ms: number;
  /** How many of the keystrokes have a time. The first key after a pause has none. */
  timed: number;
  /** How often the character was deleted again with the very next keystroke. */
  undone: number;
};

export type TypingSums = {
  /** Keystrokes on a physical keyboard that put a character into the box. */
  strokes: number;
  /** Keystrokes that deleted something. */
  deleted: number;
  /** Milliseconds of typing: the gaps between keystrokes, pauses left out. */
  activeMs: number;
  /** Characters from an on-screen keyboard. They are counted here and count towards nothing else. */
  soft: number;
  keys: KeySum[];
};

/** A key going down in the input box, as far as the measurement needs it. */
export type KeyDown = {
  code: string;
  key: string;
  /** The key is held down and repeats. */
  repeat: boolean;
  /** Pressed with Ctrl or Cmd: a shortcut, not a character. */
  shortcut: boolean;
  /** Milliseconds on any clock that only runs forward. */
  at: number;
};

const DELETING = new Set(['Backspace', 'Delete']);
/** What an on-screen keyboard reports where a physical keyboard names a key. */
const NO_KEY = new Set(['', 'Unidentified', 'Process']);

/**
 * Collects the sums of the message that is being written. It is fed two things: every key that
 * goes down, and every piece of text the box reports as inserted. The key gives the physical key
 * and the time, the inserted text gives the character, so that a letter with an accent typed
 * through a dead key counts as that letter. What the meter remembers between two keystrokes is one
 * key and one time. It keeps no list.
 */
export class TypingMeter {
  private strokes = 0;
  private deleted = 0;
  private activeMs = 0;
  private soft = 0;
  private readonly keys = new Map<string, KeySum>();
  private lastAt: number | null = null;
  /** A key went down and its character has not arrived yet. gap: the time since the keystroke before. */
  private pending: { code: string; gap: number | null } | null = null;
  private softPending = false;
  /** The key of the newest character, until the next keystroke decides whether it stays. */
  private newest: KeySum | null = null;

  keyDown(event: KeyDown): void {
    // A key that is held down has been counted once, and its repeats put nothing on the scale.
    if (event.repeat) {
      this.pending = null;
      return;
    }
    if (event.shortcut) return;
    if (DELETING.has(event.key)) {
      this.activeMs += this.tick(event.at) ?? 0;
      this.deleted += 1;
      if (this.newest) this.newest.undone += 1;
      this.newest = null;
      this.pending = null;
      return;
    }
    if (NO_KEY.has(event.code) || NO_KEY.has(event.key)) {
      this.softPending = true;
      this.pending = null;
      return;
    }
    // An accent that waits for its letter: the letter that follows carries the time of both.
    if (event.key === 'Dead') return;
    // Shift, arrows, Enter and the like put no character into the box.
    if ([...event.key].length !== 1) return;
    this.pending = { code: event.code, gap: this.tick(event.at) };
  }

  /** The box reports text that was inserted. Deleting and line breaks insert none. */
  inserted(text: string | null): void {
    const char = text ? [...text.normalize('NFC')].at(-1) : undefined;
    if (char === undefined) return;
    if (this.pending) {
      const { code, gap } = this.pending;
      this.pending = null;
      const id = `${code} ${char}`;
      let key = this.keys.get(id);
      if (!key) {
        // More different keys than a keyboard has: the rest is not worth a row.
        if (this.keys.size >= TYPING_KEYS_MAX) return;
        key = { code, char, count: 0, ms: 0, timed: 0, undone: 0 };
        this.keys.set(id, key);
      }
      key.count += 1;
      this.strokes += 1;
      // The time counts once the character is there: a key that put nothing into a full box took none.
      if (gap !== null) {
        this.activeMs += gap;
        key.ms += gap;
        key.timed += 1;
      }
      this.newest = key;
      return;
    }
    if (this.softPending) {
      this.softPending = false;
      this.soft += 1;
      this.newest = null;
    }
    // Anything else nobody typed just now: the echo of a dead key, a held key repeating.
  }

  /**
   * The sums so far. The meter goes on counting until it is reset. Times leave as whole
   * milliseconds: a browser's clock counts in fractions, and the server takes whole numbers only.
   */
  sums(): TypingSums {
    return {
      strokes: this.strokes,
      deleted: this.deleted,
      activeMs: Math.round(this.activeMs),
      soft: this.soft,
      keys: [...this.keys.values()].map((key) => ({ ...key, ms: Math.round(key.ms) })),
    };
  }

  /** The message is sent: the next one starts at zero. */
  reset(): void {
    this.strokes = 0;
    this.deleted = 0;
    this.activeMs = 0;
    this.soft = 0;
    this.keys.clear();
    this.lastAt = null;
    this.pending = null;
    this.softPending = false;
    this.newest = null;
  }

  /** Moves the clock to this keystroke. Returns the gap since the one before, or null after a pause. */
  private tick(at: number): number | null {
    const gap = this.lastAt === null ? null : at - this.lastAt;
    this.lastAt = at;
    return gap === null || gap < 0 || gap > TYPING_PAUSE_MS ? null : gap;
  }
}
