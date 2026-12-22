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

/** The five vowel colours a babble voice knows. Every vowel of the eight languages folds onto one. */
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';

/** One syllable of a babble voice. Times are milliseconds from the moment the bubble starts to fill. */
export type BabbleNote = {
  at: number;
  ms: number;
  /** Pitch at the start and at the end, in hertz. They differ where the voice glides. */
  hz: number;
  to: number;
  vowel: Vowel;
  /** Loudness relative to the voice's own level: an exclamation is a little louder. */
  level: number;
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

const VOWELS: Record<Vowel, string> = {
  a: 'aàáâãäåæаяə',
  e: 'eèéêëęěэеё',
  i: 'iìíîïıyýÿиый',
  o: 'oòóôõöøœо',
  u: 'uùúûüůуюw',
};

const VOWEL_OF = new Map<string, Vowel>();
for (const [vowel, letters] of Object.entries(VOWELS) as [Vowel, string][]) {
  for (const letter of letters) VOWEL_OF.set(letter, vowel);
}

/**
 * The syllables of a word, as the vowel each one sounds with. A run of vowels is one syllable, a
 * word without vowels but with letters or digits is one as well, and punctuation alone is none.
 * This is a way to make a voice move with the text and not a hyphenation.
 */
export function syllables(word: string): Vowel[] {
  const found: Vowel[] = [];
  let inRun = false;
  let letters = 0;
  for (const letter of word.toLowerCase()) {
    const vowel = VOWEL_OF.get(letter);
    if (/[\p{L}\p{N}]/u.test(letter)) letters += 1;
    if (vowel && !inRun) found.push(vowel);
    inRun = vowel !== undefined;
  }
  if (found.length === 0 && letters > 0) return ['e'];
  return found;
}

const SEMITONE = 2 ** (1 / 12);
/** The small melody a speaking voice moves in, in semitones around its base pitch. */
const STEPS = [0, 2, -1, 3, 0, -2, 4, 1] as const;

/** The robot's tone set as multiples of its base pitch (Appendix B). */
export const BEEP_RATIOS = [0.75, 1, 1.25, 1.5, 2] as const;
/** A beep of the babble voice lasts this long, and this much silence follows at least. */
export const BEEP_MS = { min: 45, max: 90, gap: 35 } as const;
/** The room a babbled syllable takes: shorter is a click, longer is a drawl. Divided by the voice's pace. */
export const SYLLABLE_MS = { min: 60, max: 210 } as const;

/** A number from the letters of a syllable's surroundings, so that the same text always sounds the same. */
function mix(word: string, index: number): number {
  let sum = index * 7;
  for (const letter of word) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return sum;
}

type Ending = 'question' | 'exclamation' | 'statement' | 'none';

function endingOf(word: string): Ending {
  if (/\?["'”“»)]*$/.test(word)) return 'question';
  if (/![!"'”“»)]*$/.test(word)) return 'exclamation';
  if (/[.…]["'”“»)]*$/.test(word)) return 'statement';
  return 'none';
}

/**
 * What a character's babble voice does while its bubble fills: one sound per syllable, placed
 * inside the time of the word it belongs to. The same text gives the same melody. Nothing of the
 * text can be understood from it.
 */
export function babble(text: string, voice: Voice, level: ReadingLevel, revealMs: number): BabbleNote[] {
  const notes: BabbleNote[] = [];
  const beep = voice.timbre === 'beep';
  const pace = Math.min(2, Math.max(0.5, voice.pace));

  for (const { word, start, ms } of wordStarts(text, level, revealMs)) {
    const all = syllables(word);
    if (all.length === 0) continue;
    const ending = endingOf(word);
    // A syllable needs a least time to be heard as one. A word that fills too fast for all of its
    // syllables keeps as many as fit, spread evenly over the word.
    const least = beep ? BEEP_MS.min + BEEP_MS.gap : SYLLABLE_MS.min;
    const count = Math.max(1, Math.min(all.length, Math.floor((ms * 0.8) / least)));
    const vowels = Array.from({ length: count }, (_, index) => all[Math.floor((index * all.length) / count)] ?? 'e');
    // The syllables share the first four fifths of the word's time, and none takes longer than a
    // spoken syllable does: what is left is the gap before the next word.
    const room = Math.min((ms * 0.8) / count, SYLLABLE_MS.max / pace);

    vowels.forEach((vowel, index) => {
      const last = index === vowels.length - 1;
      const seed = mix(word, index);
      const at = Math.round(start + index * room);

      if (beep) {
        const length = Math.round(Math.min(BEEP_MS.max, Math.max(BEEP_MS.min, room - BEEP_MS.gap)));
        let ratio: number = BEEP_RATIOS[seed % BEEP_RATIOS.length] ?? 1;
        let toRatio = ratio;
        if (last && ending === 'question') {
          ratio = 1.5;
          toRatio = 2;
        } else if (last && ending === 'statement') {
          ratio = seed % 2 === 0 ? 1 : 0.75;
          toRatio = ratio;
        }
        notes.push({ at, ms: length, hz: voice.pitch * ratio, to: voice.pitch * toRatio, vowel, level: 1 });
        return;
      }

      const length = Math.round(Math.max(SYLLABLE_MS.min * 0.8, room * 0.9));
      let step: number = STEPS[seed % STEPS.length] ?? 0;
      let glide = 0;
      let loud = 1;
      if (ending === 'exclamation') {
        step += 2;
        loud = 1.25;
      }
      if (last && ending === 'question') glide = 4;
      else if (last && ending === 'statement') {
        step = Math.min(step, 0);
        glide = -3;
      } else if (last && ending === 'exclamation') glide = -2;
      const hz = voice.pitch * SEMITONE ** step;
      notes.push({ at, ms: length, hz, to: hz * SEMITONE ** glide, vowel, level: loud });
    });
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
