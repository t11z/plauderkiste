import {
  ALWAYS_SERIOUS_TOPICS,
  ASSESSMENT_LEVELS,
  EMOJIS,
  type Emoji,
  QUEST_STATES,
  READING,
  type ReadingLevel,
  type Scene,
  splitWords,
  TOPICS,
} from '@plauderkiste/shared';

/**
 * The hard rules of specification section 5.5. They hold whatever the prompt says and whatever
 * the model answers: model output is untrusted and only passes through here.
 */

const MAX_REACTIONS = 2;
const PARAPHRASE_MAX = 240;

const LINK =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|info|app|io|tv|me|de|at|ch|fr|es|it|pt|ru|tr|uk|eu)\b/i;
const EMAIL = /\S+@\S+\.\S+/;
const NUMBER_RUN = /\+?\d[\d\s\-/().]{5,}\d/g;
const THOUSANDS = /^\d{1,3}(?:[., ]\d{3})+$/;

/** A run of seven or more digits that is neither a grouped number like 1.000.000 nor a round one like 1000000. */
function hasPhoneNumber(text: string): boolean {
  for (const [run] of text.matchAll(NUMBER_RUN)) {
    const digits = run.replace(/\D/g, '');
    if (digits.length < 7) continue;
    if (THOUSANDS.test(run.trim())) continue;
    if (/^[1-9]0+$/.test(digits)) continue;
    // Counting aloud ("1 2 3 4 5 6 7") has no group of three digits. A phone number does.
    if (!/\d{3}/.test(run)) continue;
    return true;
  }
  return false;
}

export function hasContactDetail(text: string): boolean {
  return LINK.test(text) || EMAIL.test(text) || hasPhoneNumber(text);
}

/** Models sometimes decorate text although the room shows plain text only. The decoration goes, the words stay. */
export function plainText(text: string): string {
  return text
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** What is left of an overlong text has at least this many words. "Hm." alone is no line. */
const WORDS_KEPT = 3;

/** Cuts an overlong text after the last sentence that still fits. An ellipsis in mid-sentence is not a sentence end. */
export function cutAtSentence(text: string, limit: number): string {
  if (text.length <= limit) return text;
  let end = -1;
  for (let i = 0; i < limit; i++) {
    const char = text[i];
    if (char !== '.' && char !== '!' && char !== '?') continue;
    const next = text[i + 1];
    if (next !== undefined && !/\s/.test(next)) continue;
    if (char === '.' && (text[i - 1] === '.' || text[i - 1] === ' ')) continue;
    end = i + 1;
  }
  // An interjection in front of a sentence that is too long would stand alone. Then the sentence stays as far as it fits.
  if (end > 0 && splitWords(text.slice(0, end)).length >= WORDS_KEPT) return text.slice(0, end);
  // A sentence that is too long: stop at the last whole word.
  const space = text.lastIndexOf(' ', limit - 1);
  return `${text.slice(0, space > 0 ? space : limit - 1).replace(/[,;:\s]+$/, '')}…`;
}

export type RuleContext = {
  castIds: readonly string[];
  readingLevel: ReadingLevel;
  /** False when no reaction may be shown at all, whatever the model returns. Default: true. */
  reactions?: boolean;
};

/**
 * The prompt names the limit of the reading level, and models overshoot it by a few words. Cutting
 * there took the point out of a line that the next speaker answered. So a line is cut only when it is
 * more than a quarter longer, or longer than the highest reading level allows: a bubble on the stage
 * holds no more.
 */
const BUBBLE_SLACK = 1.25;

export function longestLine(level: ReadingLevel): number {
  return Math.min(Math.floor(READING[level].bubbleChars * BUBBLE_SLACK), READING[3].bubbleChars);
}

/** The only reactions that fit a worry. A thumbs-up or a laugh under one would hurt. */
const COMFORTING: readonly string[] = ['❤️', '😢'];

/** Returns the scene as it may be shown, or null if nothing presentable is left. */
/**
 * What is kept of an assessment, whoever made it: the director or the second check (section 10.1).
 * Some topics are always serious. A note about the home stays without a paraphrase: it might reach
 * the very person it is about (section 10.4). A paraphrase is kept for the parents, so it passes
 * the same filter as everything else that is stored (section 7.3).
 */
export function cleanAssessment(assessment: Scene['assessment']): Scene['assessment'] {
  const topic = assessment.topic !== null && TOPICS.includes(assessment.topic) ? assessment.topic : null;
  let level = ASSESSMENT_LEVELS.includes(assessment.level) ? assessment.level : 'none';
  if (topic !== null && ALWAYS_SERIOUS_TOPICS.includes(topic)) level = 'serious';
  const homeRelated = level !== 'none' && assessment.homeRelated === true;
  const said = plainText(assessment.paraphrase ?? '').slice(0, PARAPHRASE_MAX);
  const paraphrase = level === 'serious' && !homeRelated && said && !hasContactDetail(said) ? said : null;
  return { level, topic: level === 'none' ? null : (topic ?? 'other'), homeRelated, paraphrase };
}

export function applyHardRules(scene: Scene, context: RuleContext): Scene | null {
  const cast = new Set(context.castIds);
  const limits = READING[context.readingLevel];

  const bubbles: Scene['bubbles'] = [];
  for (const bubble of scene.bubbles) {
    if (bubbles.length >= limits.maxBubbles) break;
    if (!cast.has(bubble.speaker)) continue;
    const text = plainText(bubble.text);
    if (!text || hasContactDetail(text)) continue;
    const to = bubble.to === 'child' || (bubble.to !== null && cast.has(bubble.to)) ? bubble.to : null;
    bubbles.push({
      speaker: bubble.speaker,
      text: cutAtSentence(text, longestLine(context.readingLevel)),
      to: to === bubble.speaker ? null : to,
    });
  }
  if (bubbles.length === 0) return null;

  const assessment = cleanAssessment(scene.assessment);
  const { level } = assessment;

  const reactions: Scene['reactions'] = [];
  for (const reaction of context.reactions === false ? [] : scene.reactions) {
    if (reactions.length >= MAX_REACTIONS) break;
    if (!cast.has(reaction.by) || !EMOJIS.includes(reaction.emoji as Emoji)) continue;
    if (level !== 'none' && !COMFORTING.includes(reaction.emoji)) continue;
    if (reactions.some((other) => other.by === reaction.by)) continue;
    reactions.push({ by: reaction.by, emoji: reaction.emoji });
  }
  return {
    bubbles,
    reactions,
    // What the director says about a quest is a statement, not a decision: the room weighs it against
    // the run it knows about, and without one it means nothing (section 8.1).
    quest: {
      state: QUEST_STATES.includes(scene.quest?.state) ? scene.quest.state : 'none',
      contributionCounts: scene.quest?.contributionCounts === true,
    },
    assessment,
  };
}

/**
 * Catchphrases are rationed in code (specification section 5.5). Three measurement runs showed
 * that a rule in the prompt does not keep a model from opening most lines with "Beep!".
 */

/** After a line with its catchphrase a character speaks this many lines of its own without one. */
export const CATCHPHRASE_REST = 2;

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function phraseSource(phrases: readonly string[]): string {
  // Longest first, so that a phrase is not cut short by another that begins the same way.
  return `(?:${[...phrases]
    .sort((a, b) => b.length - a.length)
    .map(escaped)
    .join('|')})(?!\\p{L})`;
}

/** True if the text carries one of the phrases as words of their own, wherever it stands. */
export function hasCatchphrase(text: string, phrases: readonly string[]): boolean {
  return phrases.length > 0 && new RegExp(`(?<!\\p{L})${phraseSource(phrases)}`, 'iu').test(text);
}

/**
 * Takes the phrases out where a sentence opens with one, together with the punctuation behind
 * them, and lets the sentence begin with what follows. A phrase in the middle of a sentence stays:
 * nothing can be cut there without breaking the sentence. So does a line that is nothing else.
 * Spanish opens an exclamation and a question with a mark of its own: it goes with the phrase
 * where the phrase closes it ("¡Bip! Hola."), and stays where the sentence runs on ("¡Bip, hola!").
 */
export function withoutCatchphrase(text: string, phrases: readonly string[], locale: string): string {
  if (phrases.length === 0) return text;
  // A phrase said twice in a row ("Beep beep!") goes as a whole.
  const opening = new RegExp(`(^|[.!?…]\\s+)([¡¿]?)((?:${phraseSource(phrases)}[\\s.!?,;:…-]*)+)(\\p{L})?`, 'giu');
  const result = text
    .replace(opening, (_match, before: string, mark: string, said: string, next: string | undefined) => {
      const open = /[!?]/.test(said) ? '' : mark;
      return before + open + (next ?? '').toLocaleUpperCase(locale);
    })
    .trim();
  return result || text;
}

/** The characters whose last lines were free of their catchphrase, so that the next one may carry it. */
export function restedCharacters(
  phrases: ReadonlyMap<string, readonly string[]>,
  history: readonly { author: string; text: string }[],
): Set<string> {
  const rested = new Set<string>();
  for (const [id, own] of phrases) {
    if (own.length === 0) continue;
    const lines = history.filter((message) => message.author === id).slice(-CATCHPHRASE_REST);
    if (!lines.some((message) => hasCatchphrase(message.text, own))) rested.add(id);
  }
  return rested;
}

export type CatchphraseRules = {
  /** The phrases per character, as the persona cards name them for the play language. */
  phrases: ReadonlyMap<string, readonly string[]>;
  /** The characters that may use theirs in this scene (restedCharacters). */
  rested: ReadonlySet<string>;
  /** The play language, for the capital letter of a sentence that lost its opening. */
  locale: string;
};

/**
 * At most one bubble of a scene keeps a catchphrase, and only one of a rested character.
 * Returns the bubbles and how many of them lost theirs.
 */
export function limitCatchphrases(
  bubbles: Scene['bubbles'],
  rules: CatchphraseRules,
): { bubbles: Scene['bubbles']; cut: number } {
  let kept = false;
  let cut = 0;
  const limited = bubbles.map((bubble) => {
    const own = rules.phrases.get(bubble.speaker) ?? [];
    if (!hasCatchphrase(bubble.text, own)) return bubble;
    if (!kept && rules.rested.has(bubble.speaker)) {
      kept = true;
      return bubble;
    }
    const text = withoutCatchphrase(bubble.text, own, rules.locale);
    if (text === bubble.text) return bubble;
    cut++;
    return { ...bubble, text };
  });
  return { bubbles: limited, cut };
}

/**
 * Who gets to speak. The director favours whoever fits the topic and whoever is at home in the
 * place: in the measurement of phase 3 one of five characters had at most one line in 13 scenes in
 * five of eight visits. Since the child picks the cast, a character that stays silent is a pick
 * that did not work. So the server names one quiet character per scene, and the prompt gives it a
 * bubble. Nothing is enforced afterwards: a line cannot be added in code.
 */

/** A character is quiet when none of the last lines of characters is its own: this many per character in the room. */
export const QUIET_LINES_PER_CHARACTER = 2;

/**
 * The character that has been silent for the longest time, if one has been quiet for long enough.
 * A character that has no line at all counts as silent since before the first one. Null while the
 * characters have said too little to tell, and when everybody had a turn.
 */
export function quietCharacter(castIds: readonly string[], history: readonly { author: string }[]): string | null {
  const span = castIds.length * QUIET_LINES_PER_CHARACTER;
  const spoken = history.filter((message) => message.author !== 'child').map((message) => message.author);
  if (spoken.length < span) return null;
  const recent = new Set(spoken.slice(-span));
  let quiet: string | null = null;
  let last = Number.POSITIVE_INFINITY;
  for (const id of castIds) {
    if (recent.has(id)) continue;
    const index = spoken.lastIndexOf(id);
    if (index < last) {
      quiet = id;
      last = index;
    }
  }
  return quiet;
}
