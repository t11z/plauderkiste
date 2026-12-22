import { type KeySum, type Language, type ReadingLevel, TYPING_PAUSE_MS, type TypingSums } from '@plauderkiste/shared';
import { type Db, tx } from '../db.ts';
import type { Milestone } from '../typing-store.ts';
import * as store from '../typing-store.ts';

/**
 * Typing measurement on the server (specification section 9): what the browser summed up is
 * checked, added to the sums of the week and of the session, and read again to see where a child
 * could use practice. That steers which quests are offered (section 9.4). None of it is shown to
 * the child, and none of it goes to a language model.
 */

/** A kind of character counts as mastered once it was used in this many messages. */
export const MILESTONE_MESSAGES = 3;
/** Weaknesses are read from the newest weeks, this many of them, the running one included. */
export const WINDOW_WEEKS = 4;
/** Below this many keystrokes in the window nothing is said about a child: there is too little to go by. */
export const ENOUGH_STROKES = 300;
/** A letter needs this many keystrokes in the window before it can be called weak. */
const ENOUGH_PER_LETTER = 8;
/** How many weak letters are named at most. */
const WEAK_LETTERS = 6;

/**
 * The letters of a play language that are not among the 26 of the plain alphabet, in small
 * letters. Typing one takes a key of its own or two keys in a row, which is a step of its own.
 * English has none, so the milestone does not exist there. Russian is written in letters of its
 * own throughout: the two listed are the ones that sit apart on the keyboard.
 */
const SPECIAL_LETTERS: Record<Language, string> = {
  de: 'äöüß',
  en: '',
  fr: 'àâæçéèêëîïôœùûüÿ',
  es: 'áéíóúüñ',
  pt: 'áâãàçéêíóôõú',
  ru: 'ёъ',
  tr: 'çğıöşü',
  it: 'àèéìíòóù',
};

const isLetter = (char: string) => /^\p{L}$/u.test(char);
const isCapital = (char: string) => /^\p{Lu}$/u.test(char);
const isDigit = (char: string) => /^\p{Nd}$/u.test(char);
const isPunctuation = (char: string) => /^\p{P}$/u.test(char);
const isSpecial = (char: string, language: Language) =>
  isLetter(char) && [...SPECIAL_LETTERS[language]].includes(char.toLocaleLowerCase(language));

/** The milestones a play language has. */
export function milestonesOf(language: Language): Milestone[] {
  return store.MILESTONES.filter((kind) => kind !== 'special' || SPECIAL_LETTERS[language] !== '');
}

/** The Monday of the week a moment lies in, as a local date. */
export function weekOf(at: number): string {
  const date = new Date(at);
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  const two = (value: number) => String(value).padStart(2, '0');
  return `${monday.getFullYear()}-${two(monday.getMonth() + 1)}-${two(monday.getDate())}`;
}

/**
 * Whether sums can have come from the meter. They come from the child's own browser and only
 * ever change this child's own statistics, so the check is about keeping nonsense out of the
 * sums, not about fending anyone off.
 */
export function plausible(sums: TypingSums): boolean {
  let strokes = 0;
  const seen = new Set<string>();
  for (const key of sums.keys) {
    const id = `${key.code} ${key.char}`;
    if (seen.has(id)) return false;
    seen.add(id);
    const points = [...key.char];
    // One character, as it stands in the box: a letter, a digit, a sign or the space. Never a control character.
    if (points.length !== 1 || /\p{C}/u.test(key.char)) return false;
    if (key.timed > key.count || key.undone > key.count) return false;
    if (key.ms > key.timed * TYPING_PAUSE_MS) return false;
    strokes += key.count;
  }
  if (strokes !== sums.strokes) return false;
  return sums.activeMs <= (sums.strokes + sums.deleted) * TYPING_PAUSE_MS;
}

/**
 * Adds what was measured for one message to the sums of the week and of the session, and counts
 * the milestones. Sums that do not add up are dropped. The message itself is not affected.
 */
export function record(
  db: Db,
  child: { id: string; language: Language },
  sessionId: string,
  sums: TypingSums,
  now: number,
): void {
  if (!plausible(sums)) return;
  const week = weekOf(now);
  tx(db, () => {
    if (sums.strokes === 0) {
      // Typed on glass, or sent without a keystroke of its own: noted, and nothing more.
      if (sums.soft > 0) store.addToWeek(db, child.id, week, { soft: sums.soft });
      return;
    }
    store.addToWeek(db, child.id, week, {
      strokes: sums.strokes,
      deleted: sums.deleted,
      activeMs: sums.activeMs,
      messages: 1,
      soft: sums.soft,
    });
    store.addKeys(db, child.id, week, sums.keys);
    store.addToSession(db, sessionId, sums);
    // A character counts for a milestone if it was typed and stayed at least once.
    const stayed = sums.keys.filter((key) => key.count > key.undone).map((key) => key.char);
    const used: Record<Milestone, boolean> = {
      capitals: stayed.some(isCapital),
      punctuation: stayed.some(isPunctuation),
      special: stayed.some((char) => isSpecial(char, child.language)),
      digits: stayed.some(isDigit),
    };
    for (const kind of milestonesOf(child.language)) {
      if (used[kind]) store.countMilestone(db, child.id, kind, MILESTONE_MESSAGES, now);
    }
  });
}

/**
 * The words to type of a quest are the one place where it is known what the child meant to type
 * (section 9.1). The first try is compared with them: how many characters there were to type,
 * and how many differ.
 */
export function recordTarget(db: Db, childId: string, chars: number, errors: number, now: number): void {
  if (chars <= 0) return;
  store.addToWeek(db, childId, weekOf(now), { targetChars: chars, targetErrors: Math.min(Math.max(errors, 0), chars) });
}

export type Weaknesses = {
  /** Where the child could use practice, in the words the quest files use for what they train. */
  trains: ReadonlySet<string>;
  /** Letters the child is slow or unsure on, in small letters, the weakest first. */
  letters: readonly string[];
};

export const NO_WEAKNESSES: Weaknesses = { trains: new Set(), letters: [] };

/** How many keystrokes a message has at least when volume is no concern, by reading level. */
const USUAL_MESSAGE: Record<ReadingLevel, number> = { 1: 18, 2: 28, 3: 40 };

/** The first week of the window that ends with the week of now. */
function windowStart(now: number): string {
  const date = new Date(now);
  return weekOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 7 * (WINDOW_WEEKS - 1)).getTime());
}

/**
 * The letters a child is slower or less sure on than on its other letters, the weakest first. A
 * capital counts for its small letter, and which one that is depends on the language: in Turkish
 * the small letter of I is ı, and the small letter of İ is i.
 */
export function weakLetters(keys: readonly KeySum[], language: Language): string[] {
  const letters = new Map<string, { count: number; ms: number; timed: number; undone: number }>();
  for (const key of keys) {
    if (!isLetter(key.char)) continue;
    const letter = key.char.toLocaleLowerCase(language);
    const sum = letters.get(letter) ?? { count: 0, ms: 0, timed: 0, undone: 0 };
    sum.count += key.count;
    sum.ms += key.ms;
    sum.timed += key.timed;
    sum.undone += key.undone;
    letters.set(letter, sum);
  }
  const all = [...letters.values()];
  const count = all.reduce((sum, letter) => sum + letter.count, 0);
  const timed = all.reduce((sum, letter) => sum + letter.timed, 0);
  if (count === 0 || timed === 0) return [];
  const usualMs = all.reduce((sum, letter) => sum + letter.ms, 0) / timed;
  const usualUndone = all.reduce((sum, letter) => sum + letter.undone, 0) / count;
  const scored: Array<{ letter: string; score: number }> = [];
  for (const [letter, sum] of letters) {
    if (sum.count < ENOUGH_PER_LETTER || sum.timed === 0) continue;
    // Slower than the child's other letters, or taken back more often: both against the child's own usual.
    const slow = usualMs > 0 ? sum.ms / sum.timed / usualMs : 1;
    const unsure = Math.max(0, sum.undone / sum.count - usualUndone);
    const score = slow + unsure * 4;
    if (score >= 1.3) scored.push({ letter, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.letter.localeCompare(b.letter))
    .slice(0, WEAK_LETTERS)
    .map((entry) => entry.letter);
}

/**
 * Where a child could use practice, read from the newest weeks (section 9.4). With too little
 * typed there is nothing to say, and the quests are drawn as for any child.
 */
export function weaknesses(
  db: Db,
  child: { id: string; language: Language; readingLevel: ReadingLevel },
  now: number,
): Weaknesses {
  const since = windowStart(now);
  const weeks = store.weeksSince(db, child.id, since);
  const strokes = weeks.reduce((sum, week) => sum + week.strokes, 0);
  const messages = weeks.reduce((sum, week) => sum + week.messages, 0);
  if (strokes < ENOUGH_STROKES || messages === 0) return NO_WEAKNESSES;
  const keys = store.keysSince(db, child.id, since);
  const reached = new Set(
    store
      .milestones(db, child.id)
      .filter((milestone) => milestone.reachedAt !== null)
      .map((milestone) => milestone.kind),
  );
  const share = (test: (char: string) => boolean, of: (char: string) => boolean) => {
    const whole = keys.filter((key) => of(key.char)).reduce((sum, key) => sum + key.count, 0);
    const part = keys.filter((key) => test(key.char)).reduce((sum, key) => sum + key.count, 0);
    return whole === 0 ? 0 : part / whole;
  };
  const any = () => true;
  const trains = new Set<string>();
  // Ordinary text has a capital in every 20 to 40 letters, a punctuation mark in every 20 to 30
  // characters. Well below that, or never in three messages, means the child goes around the key.
  if (!reached.has('capitals') || share(isCapital, isLetter) < 0.015) trains.add('capitals');
  if (!reached.has('punctuation') || share(isPunctuation, any) < 0.02) trains.add('punctuation');
  if (!reached.has('digits') || share(isDigit, any) < 0.004) trains.add('number-row');
  if (strokes / messages < USUAL_MESSAGE[child.readingLevel]) trains.add('volume');
  // Some letter is always the slowest, so weak letters raise no quest. They decide which letter a letter game takes.
  return { trains, letters: weakLetters(keys, child.language) };
}
