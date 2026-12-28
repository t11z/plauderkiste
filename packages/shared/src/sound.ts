import type { ReadingLevel } from './index.ts';
import { splitWords, wordTimes } from './room.ts';

/* Sound (specification section 15.4). What is computed here is played by the browser. */

/** The six sounds a character can make with its recorded voice. */
export const EMOTES = ['greet', 'laugh', 'wonder', 'think', 'cheer', 'comfort'] as const;
export type Emote = (typeof EMOTES)[number];

/**
 * How a babble voice is coloured. "beep" is not a voice but a tone: the robot's, whose style is
 * fixed (Appendix B).
 */
export const TIMBRES = ['warm', 'bright', 'gruff', 'soft', 'reedy', 'round', 'beep'] as const;
export type Timbre = (typeof TIMBRES)[number];

/** A character's babble voice: base pitch in hertz, relative pace, timbre. */
export type Voice = { pitch: number; pace: number; timbre: Timbre };

/** One syllable of a babble voice. Times are milliseconds from the moment the bubble starts to fill. */
export type BabbleNote = {
  at: number;
  ms: number;
  /** Pitch at the start and at the end, in hertz: every sound glides a little, most beeps do not. */
  hz: number;
  to: number;
};

/** When each word of a bubble appears, if the whole line takes revealMs. */
export function wordStarts(
  text: string,
  level: ReadingLevel,
  revealMs: number,
): { word: string; start: number; ms: number }[] {
  const times = wordTimes(text, level);
  const stretch = revealMs / (times.reduce((sum, time) => sum + time, 0) || 1);
  let at = 0;
  return splitWords(text).map((word, index) => {
    const ms = (times[index] ?? 0) * stretch;
    const start = at;
    at += ms;
    return { word, start, ms };
  });
}

/** The vowels of the eight languages. */
const VOWELS = new Set('aàáâãäåæаяəeèéêëęěэеёiìíîïıyýÿиыoòóôõöøœоuùúûüůую');

/**
 * How many syllables a word has. A run of vowels is one, a word without vowels but with letters
 * or digits is one as well, and punctuation alone is none. This is a way to make a voice move
 * with the text and not a hyphenation.
 */
export function syllables(word: string): number {
  let count = 0;
  let inRun = false;
  let letters = 0;
  for (const letter of word.toLowerCase()) {
    if (/[\p{L}\p{N}]/u.test(letter)) letters += 1;
    const vowel = VOWELS.has(letter);
    if (vowel && !inRun) count += 1;
    inRun = vowel;
  }
  return count === 0 && letters > 0 ? 1 : count;
}

/**
 * How a voice moves: the lowest pitch a syllable takes, the span above it, and where the sound
 * glides to, all as multiples. Bolle's row (warm) and Flora's (bright) are those of the style
 * sample, and the others are built after them.
 */
const MELODY: Record<Exclude<Timbre, 'beep'>, { low: number; span: number; glide: number }> = {
  warm: { low: 0.86, span: 0.34, glide: 0.9 },
  bright: { low: 0.9, span: 0.3, glide: 1.16 },
  gruff: { low: 0.84, span: 0.3, glide: 0.8 },
  soft: { low: 0.92, span: 0.24, glide: 1.06 },
  reedy: { low: 0.86, span: 0.38, glide: 1.1 },
  round: { low: 0.88, span: 0.32, glide: 0.84 },
};
/** The last syllable of a question is this much higher. */
const QUESTION_LIFT = 1.22;

/** The robot's tone set as multiples of its base pitch (Appendix B). */
export const BEEP_RATIOS = [0.75, 1, 1.25, 1.5, 2] as const;
/** A beep of the babble voice lasts this long, and this much silence follows at least. */
export const BEEP_MS = { min: 45, max: 90, gap: 35 } as const;
/** A babbled syllable is a short, soft tone. This is its length at pace 1; a slow voice holds it longer. */
export const SYLLABLE_MS = 102;
/** More sounds than this are not made for one word, and none closer together than least. */
const PER_WORD = { most: 4, least: 60 } as const;

/** A number from the letters of a word and the place of the syllable, so that the same text always sounds the same. */
function mix(word: string, index: number): number {
  let sum = index * 7;
  for (const letter of word) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 997;
  return sum;
}

/**
 * What a character's babble voice does while its bubble fills: one short sound per syllable,
 * placed inside the time of the word it belongs to. The same text gives the same melody. Nothing
 * of the text can be understood from it.
 */
export function babble(text: string, voice: Voice, level: ReadingLevel, revealMs: number): BabbleNote[] {
  const notes: BabbleNote[] = [];
  const pace = Math.min(2, Math.max(0.5, voice.pace));

  for (const { word, start, ms } of wordStarts(text, level, revealMs)) {
    const least = voice.timbre === 'beep' ? BEEP_MS.min + BEEP_MS.gap : PER_WORD.least;
    const count = Math.min(syllables(word), PER_WORD.most, Math.max(1, Math.floor(ms / least)));
    const share = ms / count;
    // In a word that fills slowly the syllables stay together, and the rest of its time is the pause after it.
    const step = Math.min(share * 0.62, 150) + share * 0.38;
    const asks = /\?["'”“»)]*$/.test(word);
    const ends = /[.!…]["'”“»)]*$/.test(word);

    for (let index = 0; index < count; index += 1) {
      const last = index === count - 1;
      const seed = mix(word, index);
      const at = Math.round(start + index * step);

      if (voice.timbre === 'beep') {
        const length = Math.round(Math.min(BEEP_MS.max, Math.max(BEEP_MS.min, step - BEEP_MS.gap)));
        let ratio: number = BEEP_RATIOS[seed % BEEP_RATIOS.length] ?? 1;
        if (last && asks) ratio = 1.5;
        else if (last && ends) ratio = seed % 3 ? 1 : 0.75;
        notes.push({ at, ms: length, hz: voice.pitch * ratio, to: voice.pitch * (last && asks ? 2 : ratio) });
        continue;
      }

      const { low, span, glide } = MELODY[voice.timbre];
      const hz = voice.pitch * (low + ((seed % 100) / 100) * span) * (last && asks ? QUESTION_LIFT : 1);
      notes.push({ at, ms: Math.floor(Math.min(SYLLABLE_MS / pace, step)), hz, to: hz * glide });
    }
  }
  return notes;
}

/* ------------------------------------------------------------------ read-aloud */

/**
 * How the browser's own voice is bent towards a character when it reads a bubble aloud: pitch
 * and rate in the units of the speech synthesis interface, where 1 is the voice as it is.
 */
export function readAloudTone(voice: Voice): { pitch: number; rate: number } {
  const pitch = 1 + Math.log2(voice.pitch / 260) * 0.45;
  return {
    pitch: Math.round(Math.min(1.8, Math.max(0.6, pitch)) * 100) / 100,
    // Read a little slower than speech: the child reads along.
    rate: Math.round(Math.min(1.05, Math.max(0.7, voice.pace * 0.85)) * 100) / 100,
  };
}

/** A voice as the browser's speech synthesis lists it. */
export type DeviceVoice = { lang: string; localService: boolean; default: boolean };

/**
 * The voice that reads aloud in the play language: one that works on the device itself. A voice
 * that sends the text to a service is never taken, so a device that has only such voices reads
 * nothing aloud (section 15.4). Among several, the one of the device's own region comes first,
 * then the one the browser calls its default. Returns the position in the list, or -1.
 */
export function pickLocalVoice(voices: readonly DeviceVoice[], language: string, deviceLocale = ''): number {
  const norm = (tag: string) => tag.toLowerCase().replace('_', '-');
  const wanted = language.toLowerCase();
  const locale = norm(deviceLocale);
  let best = -1;
  let bestRank = -1;
  voices.forEach((voice, index) => {
    const lang = norm(voice.lang);
    if (!voice.localService || (lang !== wanted && !lang.startsWith(`${wanted}-`))) return;
    const rank = (lang === locale ? 2 : 0) + (voice.default ? 1 : 0);
    if (rank > bestRank) {
      best = index;
      bestRank = rank;
    }
  });
  return best;
}
