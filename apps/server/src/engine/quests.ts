import type { Language, QuestState, QuestType, ReadingLevel } from '@plauderkiste/shared';
import type { Persona, Quest, QuestText } from '../content.ts';

/**
 * Quests and stars (specification section 8): which quest the server draws and when, how a run
 * moves from the offer to its end, how what the child typed is judged where the code can judge
 * it, and how many stars a completed quest is worth. Everything here is computed; the model only
 * says whether a message of the child adds to a quest in earnest.
 */

const DAY = 24 * 60 * 60_000;

/** The first quest of a session comes after this many messages of the child at the earliest. */
export const QUEST_FIRST_AFTER = 2;
/** After a quest ended, the child writes this many messages before the next one is offered. */
export const QUEST_GAP = 3;
/** About two to four quests per session (section 8.1). */
export const MAX_OFFERS = 4;
/** A child that turned two quests down in a session is not in the mood. No further offer in that session. */
export const MAX_REFUSALS = 2;
/** The director is asked this often to offer a drawn quest. Then the draw is dropped. */
export const OFFER_TRIES = 2;
/** An offer waits for this many messages of the child. Then it counts as ignored. */
export const OFFER_WAIT = 2;
/** This many messages in a row that add nothing: the child has moved on, and the quest rests. */
export const MISSES = 3;
/** A quest the child declined or ignored is not offered again for this long. */
export const REST = 3 * DAY;
/** After the third try the treasure chest opens anyway (section 8.3). */
export const EXACT_ATTEMPTS = 3;
/** After the second guess a character says the answer and the next question comes. */
export const ROUND_TRIES = 2;
export const MAX_CHAPTERS = 5;
/** A letter is answered and a story continued only within this time. After it the thread is dropped. */
export const FOLLOW_UP_WITHIN = 14 * DAY;
/** From here on a session counts as late, for quests that fit its end. */
export const LATE_AFTER = 10 * 60_000;
/** How much more likely a quest is drawn that trains what the typing measurement sees room for (section 9.4). */
export const PRACTICE_WEIGHT = 2;
/** How much more likely a letter game takes a letter the child is slow or unsure on. */
export const WEAK_LETTER_WEIGHT = 4;

/**
 * drawn: the server picked the quest and asked the director to offer it. offered: a character
 * offered it. active: the child took it up. completed: done, with stars. declined: the child said
 * no or stopped, or its host left the room. ignored: the child did not take it up or drifted away.
 * dropped: it ended without the child's doing, because it was never offered or the session ended.
 */
export type RunState = 'drawn' | 'offered' | 'active' | 'completed' | 'declined' | 'ignored' | 'dropped';
export const OPEN_STATES: readonly RunState[] = ['drawn', 'offered', 'active'];

export type Round = { q: string; a: string[] };
export type RunParams = {
  /** What fills {variant}: the question of "what if", the letter of the letter hunt. */
  variant?: string;
  /** The words to type. */
  target?: string;
  rounds?: Round[];
  /** Who gets the message in a bottle. */
  traveller?: string;
  chapter?: number;
};

export type QuestRun = {
  id: string;
  childId: string;
  sessionId: string;
  quest: string;
  /** The character that offers and leads it. */
  host: string;
  state: RunState;
  params: RunParams;
  /** Counted contributions. For "rounds": questions that are done. */
  contributions: number;
  /** Characters the child typed in counted contributions, with repeated runs compressed. */
  chars: number;
  /** Tries at the words to type, or guesses at the current question. While drawn: how often the director was asked. */
  attempts: number;
  /** "rounds": right answers. "exact": 1 once a try came close. */
  score: number;
  /** Messages of the child in a row that added nothing. While offered: messages that did not take it up. */
  misses: number;
  stars: number | null;
  /** Something is still to come on a later day: the answer to the letter, the next chapter. */
  due: boolean;
  drawnAt: number;
  endedAt: number | null;
};

/**
 * A text in small letters. The Turkish capital I with a dot becomes an i followed by a dot of its
 * own when it is made small. The dot is dropped here, so that the letter stays one letter.
 */
const small = (text: string) => text.toLowerCase().replace(/i\u0307/g, 'i');

/* ------------------------------------------------------------------ counting */

/**
 * The length of what the child typed, as it counts for stars: a key held down or mashed does not
 * add up (section 8.3). Runs of the same character count as two at most.
 */
export function countChars(text: string): number {
  const tidy = text.replace(/\s+/g, ' ').trim();
  let count = 0;
  let previous = '';
  let run = 0;
  for (const char of small(tidy)) {
    run = char === previous ? run + 1 : 1;
    previous = char;
    if (run <= 2) count += 1;
  }
  return count;
}

/** Where the yardstick starts, as a share of what a quest expects from the middle reading level. */
const START: Record<ReadingLevel, number> = { 1: 0.6, 2: 1, 3: 1.5 };
/** The child's own level counts once this many quests are completed. */
export const OWN_LEVEL_FROM = 3;
/** The rolling median looks at this many completed quests. */
export const OWN_LEVEL_OVER = 10;
/** The yardstick never sinks below this, so that typing little for a while does not make three stars cheap. */
const LEVEL_FLOOR = 0.3;

/**
 * The child's usual level: the median of what it typed in its last completed quests, each measured
 * against what the quest expects, so that a word game and a story can be compared. ratios: newest last.
 */
export function ownLevel(ratios: readonly number[], readingLevel: ReadingLevel): number {
  if (ratios.length < OWN_LEVEL_FROM) return START[readingLevel];
  const sorted = ratios.slice(-OWN_LEVEL_OVER).sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  const median =
    sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  return Math.max(median, LEVEL_FLOOR);
}

/** One star for completing, two for roughly the child's usual amount, three for noticeably more. */
export function starsForAmount(chars: number, expect: number, level: number): 1 | 2 | 3 {
  const usual = expect * level;
  if (chars >= usual * 1.2) return 3;
  if (chars >= usual * 0.8) return 2;
  return 1;
}

/* ------------------------------------------------------------- judged in code */

/**
 * Typographic variants of the same key do not count as slips: curly quotes, long dashes, doubled
 * spaces. Nor does the space French sets before a question mark, an exclamation mark, a colon or a
 * semicolon, nor the mark Spanish opens a question or an exclamation with: a child may type them
 * or leave them out, and a keyboard of another country has no key for the opening marks.
 */
function tidy(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[‘’‚`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[¡¿]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ (?=[?!:;])/g, '')
    .trim();
}

/** Letters and digits only, in small letters: what is left when capitals and punctuation do not matter. */
function bare(text: string): string {
  return (
    small(tidy(text))
      // Turkish has an i without a dot, and its capital is the plain I. Which of the four a child typed is no slip.
      .replace(/ı/g, 'i')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
  );
}

export function editDistance(a: string, b: string): number {
  const from = [...a];
  const to = [...b];
  let row = to.map((_, index) => index + 1);
  let corner = 0;
  for (let i = 0; i < from.length; i++) {
    corner = i;
    let left = i + 1;
    const next: number[] = [];
    for (let j = 0; j < to.length; j++) {
      const up = row[j] ?? 0;
      const value = from[i] === to[j] ? corner : 1 + Math.min(corner, left, up);
      next.push(value);
      corner = up;
      left = value;
    }
    row = next;
  }
  return to.length === 0 ? from.length : (row[to.length - 1] ?? 0);
}

/**
 * exact: every letter, capital and punctuation mark is right. close: a small deviation. off: a try
 * that is further away. other: the message is not a try at the words at all.
 */
export type ExactResult = 'exact' | 'close' | 'off' | 'other';

export function judgeExact(target: string, text: string): ExactResult {
  const want = tidy(target);
  const got = tidy(text);
  if (want === got) return 'exact';
  const wantBare = bare(want);
  const loose = editDistance(wantBare, bare(got));
  // The same words with other capitals or punctuation, or one or two slips: a small deviation.
  if (loose === 0 || editDistance(want, got) <= Math.max(2, Math.floor(want.length * 0.06))) return 'close';
  return loose <= Math.max(4, Math.floor(wantBare.length * 0.4)) ? 'off' : 'other';
}

/**
 * How far a try is from the words it was meant to be, for the typing measurement (section 9.1):
 * the characters there were to type, and how many of them differ. Typographic variants of the
 * same key do not differ, as in judgeExact.
 */
export function targetAccuracy(target: string, text: string): { chars: number; errors: number } {
  const want = tidy(target);
  const chars = [...want].length;
  return { chars, errors: Math.min(editDistance(want, tidy(text)), chars) };
}

/**
 * Whether a message holds one of the answers that count. Capitals and punctuation do not matter,
 * and a longer word may have a slip or two: the child is learning to type, not to spell. A number
 * has to be the number.
 */
export function judgeAnswer(answers: readonly string[], text: string): boolean {
  const said = bare(text);
  const words = said.split(' ');
  return answers.some((answer) => {
    const want = bare(answer);
    if (!want) return false;
    if (want.includes(' ')) return ` ${said} `.includes(` ${want} `);
    const slack = /^\p{N}+$/u.test(want) ? 0 : want.length >= 9 ? 2 : want.length >= 5 ? 1 : 0;
    return words.some((word) => editDistance(word, want) <= slack);
  });
}

/* -------------------------------------------------------------------- drawing */

export type DrawContext = {
  cast: readonly Persona[];
  /** The kinds of quests the parents switched off. */
  typesOff: readonly QuestType[];
  /** The quests that fit the place the room plays in. */
  placeQuests: readonly string[];
  now: number;
  /** How long the session has been running. */
  sessionAge: number;
  /** How many facts the memory holds about the child. */
  facts: number;
  /** For each quest, how its last run ended that reached the child, and when. */
  last: ReadonlyMap<string, { state: RunState; at: number }>;
  /** The quests of which something is still to come: a letter waiting for its answer, a story for its next chapter. */
  due: ReadonlySet<string>;
  /** Where the typing measurement sees room for practice, in the words of `trains` (section 9.4). Empty if it has nothing to say. */
  practice: ReadonlySet<string>;
};

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** Whether the clock fits the times a quest names. A quest without times fits always. */
function inTime(quest: Quest, now: number): boolean {
  const when = quest.when;
  if (!when) return true;
  const date = new Date(now);
  if (when.weekdays && !when.weekdays.includes(date.getDay())) return false;
  if (when.from !== undefined && date.getHours() < when.from) return false;
  if (when.until !== undefined && date.getHours() >= when.until) return false;
  return true;
}

export function eligible(quest: Quest, context: DrawContext): boolean {
  if (context.typesOff.includes(quest.type)) return false;
  const present = new Set(context.cast.map((persona) => persona.id));
  if (quest.host.length > 0 && !quest.host.some((id) => present.has(id))) return false;
  if (quest.needs?.cast !== undefined && context.cast.length < quest.needs.cast) return false;
  if (quest.needs?.facts && context.facts === 0) return false;
  if (quest.when?.strict && !inTime(quest, context.now)) return false;
  // A letter that still waits for its answer is not followed by a second one.
  if (quest.days === 'bottle' && context.due.has(quest.id)) return false;
  const last = context.last.get(quest.id);
  if (last) {
    if ((last.state === 'declined' || last.state === 'ignored') && context.now - last.at < REST) return false;
    if (last.state === 'completed' && sameDay(last.at, context.now)) return false;
  }
  return true;
}

/** How much more or less likely a quest is drawn than an ordinary one (section 8.2). */
export function weight(quest: Quest, context: DrawContext): number {
  let value = 1;
  const last = context.last.get(quest.id);
  if (!last) value *= 2;
  else if (context.now - last.at > 14 * DAY) value *= 1.5;
  else if (last.state === 'completed' && context.now - last.at < REST) value *= 0.3;
  if (quest.prefers.some((id) => context.cast.some((persona) => persona.id === id))) value *= 1.5;
  if (context.placeQuests.includes(quest.id)) value *= 2;
  const when = quest.when;
  if (when && (when.weekdays || when.from !== undefined || when.until !== undefined)) {
    value *= inTime(quest, context.now) ? 2 : 0.3;
  }
  if (when?.late) value *= context.sessionAge >= LATE_AFTER ? 3 : 0.5;
  // A story that is to be continued comes back the next day rather than something new.
  if (quest.days === 'chapters' && context.due.has(quest.id)) value *= 6;
  // What the child goes around on the keyboard comes up more often, and is never the only thing on offer.
  if (quest.trains.some((what) => context.practice.has(what))) value *= PRACTICE_WEIGHT;
  return value;
}

/** A weighted draw over all quests that can be offered right now. null if there is none. */
export function drawQuest(quests: Iterable<Quest>, context: DrawContext, random: () => number): Quest | null {
  const pool = [...quests].filter((quest) => eligible(quest, context));
  const weights = pool.map((quest) => weight(quest, context));
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return null;
  let point = random() * total;
  for (const [index, quest] of pool.entries()) {
    point -= weights[index] ?? 0;
    if (point < 0) return quest;
  }
  return pool.at(-1) ?? null;
}

function pick<T>(list: readonly T[], random: () => number): T | undefined {
  return list[Math.min(Math.floor(random() * list.length), list.length - 1)];
}

/**
 * The letter of a letter game. A letter the child is slow or unsure on is this many times as
 * likely as another one of the file. The file decides which letters can be played at all, because
 * a hunt for words with X would be no fun in any language.
 */
export function pickLetter(
  variants: readonly string[],
  weak: readonly string[],
  language: Language,
  random: () => number,
): string | undefined {
  const weights = variants.map((variant) =>
    weak.includes(variant.toLocaleLowerCase(language)) ? WEAK_LETTER_WEIGHT : 1,
  );
  let point = random() * weights.reduce((sum, value) => sum + value, 0);
  for (const [index, variant] of variants.entries()) {
    point -= weights[index] ?? 0;
    if (point < 0) return variant;
  }
  return variants.at(-1);
}

/**
 * Who offers a quest: its host or a substitute, a character it prefers, a character whose kind of
 * quest it is, or anyone in the room, in that order. null if a fixed host is not there.
 */
export function hostFor(quest: Quest, cast: readonly Persona[], random: () => number): string | null {
  const present = new Set(cast.map((persona) => persona.id));
  if (quest.host.length > 0) return quest.host.find((id) => present.has(id)) ?? null;
  const preferred = quest.prefers.find((id) => present.has(id));
  if (preferred) return preferred;
  const suited = cast.filter((persona) => persona.questTypes.includes(quest.type));
  return pick(suited.length > 0 ? suited : cast, random)?.id ?? null;
}

/** What a run needs beyond the quest itself: the drawn variant, the words, the questions, who travels. */
export function prepare(
  quest: Quest,
  text: QuestText,
  setting: {
    cast: readonly Persona[];
    host: string;
    chapter: number;
    language: Language;
    weakLetters?: readonly string[];
  },
  random: () => number,
): RunParams {
  const params: RunParams = {};
  if (text.variants.length > 0) {
    const letters = quest.trains.includes('target-keys') && text.variants.every((variant) => [...variant].length === 1);
    params.variant = letters
      ? pickLetter(text.variants, setting.weakLetters ?? [], setting.language, random)
      : pick(text.variants, random);
  }
  if (quest.mechanic === 'exact') params.target = pick(text.targets, random);
  if (quest.mechanic === 'rounds') {
    const pool = [...text.rounds];
    const rounds: Round[] = [];
    while (rounds.length < quest.contributions && pool.length > 0) {
      const [round] = pool.splice(Math.min(Math.floor(random() * pool.length), pool.length - 1), 1);
      if (round) rounds.push(round);
    }
    params.rounds = rounds;
  }
  if (quest.days === 'bottle') {
    const others = setting.cast.filter((persona) => persona.id !== setting.host);
    params.traveller = pick(others, random)?.id;
  }
  if (quest.days === 'chapters') params.chapter = setting.chapter;
  return params;
}

/* ------------------------------------------------------------------ the course */

/** What the code found in a message of the child, for a quest it can judge itself. */
export type Verdict =
  | { kind: 'words'; result: ExactResult; attempt: number; completed: boolean }
  | {
      kind: 'round';
      question: string;
      answer: string;
      result: 'right' | 'again' | 'told';
      completed: boolean;
    };

export type Step = {
  run: QuestRun;
  verdict: Verdict | null;
  /** A line the room adds itself after the next scene: the words once more, or the next question. */
  roomLine: string | null;
  /** The quest is complete with this message. */
  stars: number | null;
};

/**
 * Judges a message of the child where the code can: the words to type, the answer to a question
 * from the file. For every other quest, and for a run that is not active, nothing happens here.
 */
export function judgeMessage(run: QuestRun, quest: Quest, text: string): Step {
  const nothing: Step = { run, verdict: null, roomLine: null, stars: null };
  if (run.state !== 'active') return nothing;
  if (quest.mechanic === 'exact') {
    const target = run.params.target;
    if (target === undefined) return nothing;
    const result = judgeExact(target, text);
    if (result === 'other')
      return { ...nothing, verdict: { kind: 'words', result, attempt: run.attempts, completed: false } };
    const attempt = run.attempts + 1;
    const score = result === 'close' ? 1 : run.score;
    const completed = result === 'exact' || attempt >= EXACT_ATTEMPTS;
    // Three stars for the first try without a slip, two for a later one or a small deviation, one in any case.
    const stars = !completed ? null : result === 'exact' ? (attempt === 1 ? 3 : 2) : score > 0 ? 2 : 1;
    return {
      run: { ...run, attempts: attempt, score, misses: 0, contributions: completed ? 1 : 0 },
      verdict: { kind: 'words', result, attempt, completed },
      roomLine: completed ? null : target,
      stars,
    };
  }
  if (quest.mechanic === 'rounds') {
    const rounds = run.params.rounds ?? [];
    const round = rounds[run.contributions];
    if (!round) return nothing;
    const right = judgeAnswer(round.a, text);
    const tries = run.attempts + 1;
    const moves = right || tries >= ROUND_TRIES;
    const contributions = run.contributions + (moves ? 1 : 0);
    const score = run.score + (right ? 1 : 0);
    const completed = contributions >= rounds.length;
    return {
      run: { ...run, contributions, score, attempts: moves ? 0 : tries, misses: 0 },
      verdict: {
        kind: 'round',
        question: round.q,
        answer: round.a[0] ?? '',
        result: right ? 'right' : moves ? 'told' : 'again',
        completed,
      },
      roomLine: moves && !completed ? (rounds[contributions]?.q ?? null) : null,
      // A star for every question the child got right, and one in any case.
      stars: completed ? Math.min(Math.max(score, 1), 3) : null,
    };
  }
  return nothing;
}

/** How a run stands after a scene that answered the child. ended: the run is over without stars. */
export type Turn = {
  run: QuestRun;
  ended: 'declined' | 'ignored' | 'dropped' | null;
  /** The last contribution was counted: the quest is complete, and the stars are worked out from run.chars. */
  completed: boolean;
  /** The scene leaves room for the offer, which the room then makes. That counts once the child has seen it: see offered(). */
  offering: boolean;
  roomLine: string | null;
};

/**
 * Moves a run on by what the director returned for the scene that answered the child. typed: what
 * the child wrote since the last scene that was judged, counted as for stars. The code trusts the
 * director for one thing only, whether a message adds to the quest, and takes "declined" at its word.
 */
export function judgeScene(
  run: QuestRun,
  quest: Quest,
  said: { state: QuestState; contributionCounts: boolean },
  typed: number,
): Turn {
  const same: Turn = { run, ended: null, completed: false, offering: false, roomLine: null };
  if (run.state === 'drawn') {
    const asked: QuestRun = { ...run, attempts: run.attempts + 1 };
    if (said.state === 'offered') return { ...same, run: asked, offering: true };
    return asked.attempts >= OFFER_TRIES ? { ...same, ended: 'dropped' } : { ...same, run: asked };
  }
  if (run.state === 'offered') {
    if (said.state === 'declined') return { ...same, ended: 'declined' };
    if (said.state !== 'active') {
      const misses = run.misses + 1;
      return misses >= OFFER_WAIT ? { ...same, ended: 'ignored' } : { ...same, run: { ...run, misses } };
    }
    const started: QuestRun = { ...run, state: 'active', attempts: 0, misses: 0 };
    if (quest.mechanic === 'exact') {
      return { ...same, run: started, roomLine: run.params.target ?? null };
    }
    if (quest.mechanic === 'rounds') return { ...same, run: started, roomLine: run.params.rounds?.[0]?.q ?? null };
    return said.contributionCounts ? count(started, quest, typed) : { ...same, run: started };
  }
  if (run.state !== 'active') return same;
  if (said.state === 'declined') return { ...same, ended: 'declined' };
  // The words and the answers were judged when the message came in. Only a child that moves on is noted here.
  if (quest.mechanic !== 'free') return same;
  if (said.contributionCounts) return count(run, quest, typed);
  const misses = run.misses + 1;
  return misses >= MISSES ? { ...same, ended: 'ignored' } : { ...same, run: { ...run, misses } };
}

function count(run: QuestRun, quest: Quest, typed: number): Turn {
  const contributions = run.contributions + 1;
  return {
    run: { ...run, contributions, chars: run.chars + typed, misses: 0 },
    ended: null,
    completed: contributions >= quest.contributions,
    offering: false,
    roomLine: null,
  };
}

/** The offer has reached the child: from here on its messages are read as an answer to it. */
export function offered(run: QuestRun): QuestRun {
  return { ...run, state: 'offered', attempts: 0, misses: 0 };
}

/** Counts a message that was no try and no answer, for a quest the code judges. Three in a row end it. */
export function missed(run: QuestRun): { run: QuestRun; ended: 'ignored' | null } {
  const misses = run.misses + 1;
  return misses >= MISSES ? { run, ended: 'ignored' } : { run: { ...run, misses }, ended: null };
}

/* ------------------------------------------------------------ for the director */

/**
 * What the director learns about a quest for one scene (section 5.3, block 7). by is the id of the
 * character that leads it, host and traveller are names as the director reads them.
 */
export type QuestCue =
  | { kind: 'offer'; by: string; host: string; offer: string; direction: string }
  | {
      kind: 'offered';
      by: string;
      host: string;
      offer: string;
      direction: string;
      adds: 'words' | 'question' | null;
      /** False for a scene that answers nothing the child wrote: nothing is judged then. */
      judged: boolean;
    }
  | { kind: 'active'; by: string; host: string; direction: string; done: number; of: number; judged: boolean }
  | {
      kind: 'words';
      by: string;
      host: string;
      direction: string;
      target: string;
      verdict: Extract<Verdict, { kind: 'words' }> | null;
      /** Without a verdict: the child has not seen the words yet, and the room adds them after the scene. */
      roomAdds: boolean;
    }
  | {
      kind: 'round';
      by: string;
      host: string;
      direction: string;
      /** The question that is open, for a scene in which nothing was answered. */
      open: string | null;
      verdict: Extract<Verdict, { kind: 'round' }> | null;
      /** Without a verdict: the child has not seen the open question yet, and the room asks it after the scene. */
      roomAdds: boolean;
    }
  | { kind: 'answer'; by: string; traveller: string };

/** The texts of a run as the director reads them: placeholders filled, and the chapter said. */
export function runTexts(
  text: QuestText,
  run: Pick<QuestRun, 'host' | 'params'>,
  name: (id: string) => string,
): { offer: string; direction: string } {
  const fill = (line: string) =>
    line
      .replaceAll('{variant}', run.params.variant ?? '')
      .replaceAll('{host}', name(run.host))
      .replaceAll('{traveller}', run.params.traveller ? name(run.params.traveller) : '');
  const chapter = run.params.chapter;
  let direction = fill(text.direction);
  if (chapter !== undefined) {
    direction +=
      chapter <= 1
        ? ' This is the first chapter: the story begins today.'
        : chapter >= MAX_CHAPTERS
          ? ` This is chapter ${chapter} and the last one. What happened so far is in the memory: pick the story up there and bring it to a good end, without an open question.`
          : ` This is chapter ${chapter} of at most ${MAX_CHAPTERS}. What happened so far is in the memory: pick the story up there and do not begin a new one.`;
  }
  return { offer: fill(chapter !== undefined && chapter > 1 ? (text.offerNext ?? text.offer) : text.offer), direction };
}

const STOP =
  'If the child wants to stop or has clearly moved on to something else, return quest.state "declined" and follow the child.';
const STARS = 'The room shows the stars itself.';

/**
 * Block 7 of the prompt. Quest texts are data from the catalogue, in the play language.
 * maxBubbles: how many bubbles a scene may have for this child. A line the room adds is one of them.
 */
export function questBlock(cue: QuestCue, maxBubbles: number): string {
  const head = '# Quest\n';
  const own = Math.max(maxBubbles - 1, 1);
  const fewer = `The line counts as a bubble of the scene, so write at most ${own === 1 ? 'one bubble' : `${own} bubbles`} yourself.`;
  const adds = (what: 'words' | 'question' | null, host: string, when: string) =>
    what === null
      ? ''
      : `\n${when} the room itself adds one line right after your scene, spoken by ${host}: ${
          what === 'words' ? 'the exact words to type' : 'the first question'
        }. Lead up to it and do not write it yourself. ${fewer}`;
  switch (cue.kind) {
    case 'offer':
      return `${head}The room has a small game ready. ${cue.host} would invite the child to it right after your scene, with this line: "${cue.offer}"
You decide whether this is a moment for it:
- It is one: return quest.state "offered". The room itself then adds the line, spoken by ${cue.host}. Your scene answers what the child wrote, asks nothing and says nothing about a game. ${fewer}
- It is none, because the child has a worry, asked something that needs a full answer or is in the middle of telling something: return "none". Then the line is not said, and your scene is like any other.`;
    case 'offered':
      if (!cue.judged) {
        return `${head}${cue.host} has offered a small game, and the child has not answered yet: "${cue.offer}"
Nothing is judged in this scene, and nobody repeats the offer. Return quest.state "offered" and contributionCounts false.`;
      }
      return `${head}${cue.host} has just offered a small game: "${cue.offer}"
What it would be: ${cue.direction}
Judge the newest message of the child:
- It takes the game up, with a yes or by simply starting: return quest.state "active"${
        cue.adds === null ? ', and contributionCounts true if the message is already a contribution' : ''
      }. The characters start right away.
- It says no or would rather do something else: return "declined". Nobody insists and nobody is disappointed.
- It does neither: return "offered" and answer what the child wrote. Nobody repeats the offer.${adds(cue.adds, cue.host, 'If the child takes it up,')}`;
    case 'active': {
      const lead = `${head}A small game is under way, led by ${cue.host}: ${cue.direction}\nThe child has made ${cue.done} of ${cue.of} contributions.`;
      if (!cue.judged) {
        return `${lead}\nNothing is judged in this scene. The characters may gently stay with the game. Return quest.state "active" and contributionCounts false.`;
      }
      const then =
        cue.done + 1 >= cue.of
          ? `If it counts, the game is complete with it: the characters bring it to a happy end in this scene, without a question. ${STARS}`
          : 'If it counts, a character leads on to the next step.';
      return `${lead}
Judge the newest message of the child: contributionCounts is true if it adds to the game in earnest. Random letters, a bare "ok" or something beside the point do not count. Nobody remarks on that, on letters or on a keyboard: a character asks for the same thing once more in other words. Nobody counts steps or contributions aloud.
${then}
Return quest.state "active". ${STOP}`;
    }
    case 'words': {
      const lead = `${head}A small game is under way, led by ${cue.host}: ${cue.direction}\nThe words to type: "${cue.target}"`;
      const verdict = cue.verdict;
      const again = `The room itself repeats the words right after your scene, spoken by ${cue.host}: do not write them yourself. ${fewer} Return quest.state "active". ${STOP}`;
      if (verdict === null) {
        return `${lead}\nNothing is judged in this scene. ${
          cue.roomAdds
            ? `The room itself adds the words right after your scene, spoken by ${cue.host}: do not write them yourself. ${fewer}`
            : 'Never write the words yourself.'
        } Return quest.state "active" and contributionCounts false.`;
      }
      if (verdict.result === 'other') {
        return `${lead}\nThe newest message of the child is not a try at the words. Answer what the child wrote; ${cue.host} may point to the words once, without writing them. Return quest.state "active". ${STOP}`;
      }
      if (verdict.result === 'exact') {
        return `${lead}\nThe child has just typed them exactly right${
          verdict.attempt === 1 ? ', at the first go' : ''
        }. The game is complete: the characters cheer, and ${cue.host} says in one sentence what happens now. ${STARS} Return quest.state "none".`;
      }
      if (verdict.completed) {
        return `${lead}\nThat was the third try of the child. It was not quite the same, and it works all the same: the characters celebrate, ${cue.host} says in one sentence what happens now, and nobody mentions a mistake. ${STARS} Return quest.state "none".`;
      }
      return `${lead}\nThe child has just tried (try ${verdict.attempt} of ${EXACT_ATTEMPTS}), and ${
        verdict.result === 'close' ? 'only one small thing is still different' : 'a few things are still different'
      }. The characters are glad about the try and invite the child to have one more go. Nobody says what was wrong. ${again}`;
    }
    case 'round': {
      const lead = `${head}A small game is under way, led by ${cue.host}: ${cue.direction}`;
      const verdict = cue.verdict;
      if (verdict === null) {
        return `${lead}\n${
          cue.open ? `The question that is open: "${cue.open}" ` : ''
        }Nothing is judged in this scene, and nobody gives the answer away.${
          cue.roomAdds
            ? ` The room itself asks the question right after your scene, spoken by ${cue.host}: do not ask it yourself. ${fewer}`
            : ''
        } Return quest.state "active" and contributionCounts false.`;
      }
      const question = `The question was: "${verdict.question}" The answer that counts: "${verdict.answer}".`;
      const next = verdict.completed
        ? `That was the last question: the characters bring the game to a happy end and ask for nothing more. ${STARS} Return quest.state "none".`
        : `The room itself adds the next question right after your scene, spoken by ${cue.host}: do not ask it yourself, and ask nothing else. ${fewer} Return quest.state "active". ${STOP}`;
      if (verdict.result === 'right')
        return `${lead}\n${question} The child has just answered it right. ${cue.host} cheers. ${next}`;
      if (verdict.result === 'told') {
        return `${lead}\n${question} The second guess of the child was not it either. ${cue.host} says the answer kindly and that it was a tricky one. ${next}`;
      }
      return `${lead}\n${question} The child has just guessed something else. The scene has a hint: ${cue.host} says one true thing about "${verdict.answer}", such as where one finds it or what it is good for, without saying the word, and asks the child to guess once more. Nobody weighs whether the guess could be right after all. Return quest.state "active". ${STOP}`;
    }
    case 'answer':
      return `${head}Something to come back to: at the last visit the child put a letter into a bottle for ${cue.traveller}, who was about to go on a trip. ${cue.traveller} is back and answers the letter in this greeting, warmly, in one or two sentences, with one small thing from the trip. What the letter said is in the memory, as far as it is known. ${cue.traveller} makes up nothing the child is supposed to have written. Return quest.state "none".`;
  }
}
