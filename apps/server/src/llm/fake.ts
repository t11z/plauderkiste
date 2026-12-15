import type { Language, Scene } from '@plauderkiste/shared';
import type { SessionDigest } from '../engine/memory.ts';
import type { DigestHint, SceneHint } from '../engine/types.ts';
import { estimateTokens, type ObjectRequest, type ObjectResult } from './types.ts';

/**
 * The built-in provider without a key (specification section 13.1). It returns prepared scenes,
 * so tests run without randomness and a fresh instance can be tried before a model is chosen.
 * The lines say openly that they are prepared: nobody should mistake the fake for a model.
 */

export const FAKE_MODEL = 'prepared-scenes';

type Line = { by: 0 | 1; to: 'child' | 'other' | null; text: string };
type Lines = {
  first: Line[];
  back: Line[];
  /** Replaces the first line of the greeting when an earlier visit is remembered. */
  remembered: Line;
  /** What the prepared digest writes down. It says openly that no model summarised anything. */
  episode: string;
  parentLine: string;
  /** Replaces the second line of the greeting on the day the signpost is new. */
  signpost: Line;
  arrived: Line[];
  /** The second line of an arrival when the second speaker is new in the room. */
  newcomer: Line;
  wrote: Line[][];
  idle: Line[][];
  reaction: Line[];
};

const TEXTS: Partial<Record<Language, Lines>> & { en: Lines } = {
  en: {
    first: [
      { by: 0, to: 'child', text: 'Hello {child}! I am {a}. Nice to meet you!' },
      { by: 1, to: 'child', text: 'And I am {b}. We are glad you are here.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Hello {child}! Good to see you again. We are here: {place}.' },
      { by: 1, to: 'child', text: 'What shall we talk about today?' },
    ],
    remembered: { by: 0, to: 'child', text: 'Hello {child}! Last time we met here: {last}. Now we are here: {place}.' },
    episode: '{child} was here ({place}) and wrote {lines} messages. Prepared note: no model summarised this visit.',
    parentLine: 'Prepared note without a model: {lines} messages were written.',
    signpost: { by: 1, to: 'child', text: 'Look, a signpost! Tap it and choose a place and friends.' },
    arrived: [
      { by: 0, to: 'child', text: 'Here we are, {child}! This is: {place}.' },
      { by: 1, to: 'other', text: 'I like it here, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Hello {child}! I am {b}, and I am new in the room.' },
    wrote: [
      [
        { by: 0, to: 'child', text: 'Thank you, {child}! I only know a few prepared sentences so far.' },
        { by: 1, to: 'other', text: 'Me too, {a}. But I like it here.' },
      ],
      [
        { by: 0, to: 'child', text: 'That sounds interesting. Tell us more!' },
        { by: 1, to: 'child', text: 'Yes, please! What happened next?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, did you read that too?' },
        { by: 1, to: 'child', text: 'I did! What do you like best about it, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'I read every word, {child}. What else is on your mind?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, what is your favourite colour?' },
        { by: 1, to: 'child', text: 'Blue, like the sky. And yours, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'It is so quiet. Shall we count to three, {b}?' },
        { by: 1, to: 'other', text: 'Good idea. One, two, three ...' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, a {emoji}! Thank you, {child}.' }],
  },
  de: {
    first: [
      { by: 0, to: 'child', text: 'Hallo {child}! Ich bin {a}. Schön, dich kennenzulernen!' },
      { by: 1, to: 'child', text: 'Und ich bin {b}. Schön, dass du da bist.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Hallo {child}! Schön, dass du wieder da bist. Wir sind hier: {place}.' },
      { by: 1, to: 'child', text: 'Worüber wollen wir heute reden?' },
    ],
    remembered: {
      by: 0,
      to: 'child',
      text: 'Hallo {child}! Letztes Mal waren wir hier: {last}. Jetzt sind wir hier: {place}.',
    },
    episode:
      '{child} war hier ({place}) und hat {lines} Nachrichten geschrieben. Vorbereitete Notiz: Kein Modell hat diesen Besuch zusammengefasst.',
    parentLine: 'Vorbereitete Notiz ohne Modell: Es wurden {lines} Nachrichten geschrieben.',
    signpost: { by: 1, to: 'child', text: 'Schau, ein Wegweiser! Tipp ihn an und such dir Ort und Freunde aus.' },
    arrived: [
      { by: 0, to: 'child', text: 'Da sind wir, {child}! Hier ist: {place}.' },
      { by: 1, to: 'other', text: 'Hier gefällt es mir, {a}.' },
    ],
    newcomer: { by: 1, to: 'child', text: 'Hallo {child}! Ich bin {b} und neu im Zimmer.' },
    wrote: [
      [
        { by: 0, to: 'child', text: 'Danke, {child}! Ich kenne bisher nur ein paar vorbereitete Sätze.' },
        { by: 1, to: 'other', text: 'Ich auch, {a}. Aber mir gefällt es hier.' },
      ],
      [
        { by: 0, to: 'child', text: 'Das klingt spannend. Erzähl uns mehr!' },
        { by: 1, to: 'child', text: 'Ja, bitte! Was ist dann passiert?' },
      ],
      [
        { by: 0, to: 'other', text: '{b}, hast du das auch gelesen?' },
        { by: 1, to: 'child', text: 'Habe ich! Was gefällt dir daran am besten, {child}?' },
      ],
      [{ by: 0, to: 'child', text: 'Ich habe jedes Wort gelesen, {child}. Was geht dir noch durch den Kopf?' }],
    ],
    idle: [
      [
        { by: 0, to: 'other', text: '{b}, was ist deine Lieblingsfarbe?' },
        { by: 1, to: 'child', text: 'Blau, wie der Himmel. Und deine, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Es ist so still. Wollen wir bis drei zählen, {b}?' },
        { by: 1, to: 'other', text: 'Gute Idee. Eins, zwei, drei ...' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, ein {emoji}! Danke, {child}.' }],
  },
};

function pick<T>(list: readonly T[], index: number): T {
  const item = list[((index % list.length) + list.length) % list.length];
  if (item === undefined) throw new Error('The fake provider has no line for this situation.');
  return item;
}

export function fakeScene(hint: SceneHint): Scene {
  const { cast, event, turn } = hint;
  const texts = TEXTS[hint.language] ?? TEXTS.en;
  // Whoever the child clicked answers first. In a greeting or an arrival the host of the place does.
  const asked = event.type === 'child-wrote' ? event.to : hint.host;
  const first = asked ? cast.findIndex((member) => member.id === asked) : -1;
  // A character that has been quiet for a while speaks, as the first one unless somebody was asked.
  const quiet = cast.find((member) => member.id === hint.quiet);
  const a = first >= 0 || !quiet ? pick(cast, first >= 0 ? first : turn) : quiet;
  const others = cast.filter((member) => member.id !== a.id);
  // The second speaker is always someone else, also in the smallest room. After a move it is someone new, if anyone is.
  const newcomer = event.type === 'arrived' ? others.find((member) => event.newcomers.includes(member.id)) : undefined;
  const b = newcomer ?? (quiet && quiet.id !== a.id ? quiet : pick(others, turn));
  // With one line only the second speaker would not get a word.
  const quietIsSecond = quiet?.id === b.id;
  const answer = pick(texts.wrote, turn);
  const [opening, second] = texts.arrived;
  // A greeting shows that the room remembers: it names the place of the last visit it has a note of.
  const hello = hint.lastVisit ? texts.remembered : texts.back[0];
  const back = [hello, event.type === 'session-start' && event.signpost ? texts.signpost : texts.back[1]].flatMap(
    (line) => line ?? [],
  );
  const lines =
    event.type === 'session-start'
      ? event.firstVisit
        ? texts.first
        : back
      : event.type === 'arrived'
        ? [opening, newcomer ? texts.newcomer : second].flatMap((line) => line ?? [])
        : event.type === 'idle'
          ? pick(texts.idle, event.count - 1)
          : event.type === 'reaction'
            ? texts.reaction
            : quietIsSecond && answer.length < 2
              ? pick(texts.wrote, turn + 1)
              : answer;
  const fill = (text: string) =>
    text
      .replaceAll('{child}', hint.childName)
      .replaceAll('{place}', hint.place)
      .replaceAll('{last}', hint.lastVisit ?? '')
      .replaceAll('{a}', a.name)
      .replaceAll('{b}', b.name)
      .replaceAll('{emoji}', event.type === 'reaction' ? event.emoji : '');
  return {
    bubbles: lines.map((line) => {
      const speaker = line.by === 0 ? a : b;
      const other = line.by === 0 ? b : a;
      return { speaker: speaker.id, text: fill(line.text), to: line.to === 'other' ? other.id : line.to };
    }),
    reactions: event.type === 'child-wrote' && turn % 3 === 0 ? [{ by: b.id, emoji: '👍' }] : [],
    quest: { state: 'none', contributionCounts: false },
    assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
  };
}

/** The digest of the fake: one prepared sentence for memory and one for the parents, and no facts. */
export function fakeDigest(hint: DigestHint): SessionDigest {
  const texts = TEXTS[hint.language] ?? TEXTS.en;
  const fill = (text: string) =>
    text
      .replaceAll('{child}', hint.childName)
      .replaceAll('{place}', hint.place)
      .replaceAll('{lines}', String(hint.childLines));
  return {
    episode: fill(texts.episode),
    facts: [],
    openThreads: [],
    relationNotes: [],
    parentLine: fill(texts.parentLine),
    topics: [],
  };
}

function wait(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  if (ms <= 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** delayMs stands in for the time a model needs, so the thinking animation can be seen with the fake too. */
export async function fakeGenerate<T>(request: ObjectRequest<T>, delayMs: number): Promise<ObjectResult<T>> {
  const started = Date.now();
  // Nobody watches a digest being written, so it does not pretend to take time.
  const digest = request.hint !== undefined && 'kind' in request.hint;
  const completed = await wait(digest ? 0 : delayMs, request.signal);
  const usage = {
    inputTokens: estimateTokens(request.system) + estimateTokens(request.prompt),
    cachedInputTokens: 0,
    outputTokens: 0,
    estimated: true,
  };
  const done = () => Date.now() - started;
  if (!completed) return { ok: false, problem: 'aborted', usage, ms: done() };
  if (!request.hint) return { ok: false, problem: 'format', usage, ms: done() };
  const prepared = 'kind' in request.hint ? fakeDigest(request.hint) : fakeScene(request.hint);
  const parsed = request.schema.safeParse(prepared);
  if (!parsed.success) return { ok: false, problem: 'format', usage, ms: done() };
  usage.outputTokens = estimateTokens(JSON.stringify(parsed.data));
  return { ok: true, object: parsed.data, usage, ms: done() };
}
