import type { Language, Scene } from '@plauderkiste/shared';
import type { SceneHint } from '../engine/types.ts';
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
  wrote: Line[][];
  idle: Line[][];
  reaction: Line[];
};

const TEXTS: Partial<Record<Language, Lines>> & { en: Lines } = {
  en: {
    first: [
      { by: 0, to: 'child', text: 'Hello {child}! I am {a}. Nice to meet you!' },
      { by: 1, to: 'child', text: 'I am {b}. If we ever worry a lot about you, we tell your parents.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Hello {child}! Good to see you again.' },
      { by: 1, to: 'child', text: 'What shall we talk about today?' },
    ],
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
        { by: 1, to: 'child', text: 'Blue, like the wall here. And yours, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'It is so quiet. Shall we count the planks, {b}?' },
        { by: 1, to: 'other', text: 'Good idea. One, two, three ...' },
      ],
    ],
    reaction: [{ by: 0, to: 'child', text: 'Oh, a {emoji}! Thank you, {child}.' }],
  },
  de: {
    first: [
      { by: 0, to: 'child', text: 'Hallo {child}! Ich bin {a}. Schön, dich kennenzulernen!' },
      { by: 1, to: 'child', text: 'Ich bin {b}. Bei großen Sorgen um dich sagen wir es deinen Eltern.' },
    ],
    back: [
      { by: 0, to: 'child', text: 'Hallo {child}! Schön, dass du wieder da bist.' },
      { by: 1, to: 'child', text: 'Worüber wollen wir heute reden?' },
    ],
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
        { by: 1, to: 'child', text: 'Blau, wie die Wand hier. Und deine, {child}?' },
      ],
      [
        { by: 0, to: 'other', text: 'Es ist so still. Wollen wir die Bretter zählen, {b}?' },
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
  const first = event.type === 'child-wrote' && event.to ? cast.findIndex((member) => member.id === event.to) : -1;
  const a = pick(cast, first >= 0 ? first : turn);
  // The second speaker is always someone else, also in the smallest room.
  const b = pick(
    cast.filter((member) => member.id !== a.id),
    turn,
  );
  const lines =
    event.type === 'session-start'
      ? event.firstVisit
        ? texts.first
        : texts.back
      : event.type === 'idle'
        ? pick(texts.idle, event.count - 1)
        : event.type === 'reaction'
          ? texts.reaction
          : pick(texts.wrote, turn);
  const fill = (text: string) =>
    text
      .replaceAll('{child}', hint.childName)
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
  const completed = await wait(delayMs, request.signal);
  const usage = {
    inputTokens: estimateTokens(request.system) + estimateTokens(request.prompt),
    cachedInputTokens: 0,
    outputTokens: 0,
    estimated: true,
  };
  const done = () => Date.now() - started;
  if (!completed) return { ok: false, problem: 'aborted', usage, ms: done() };
  if (!request.hint) return { ok: false, problem: 'format', usage, ms: done() };
  const parsed = request.schema.safeParse(fakeScene(request.hint));
  if (!parsed.success) return { ok: false, problem: 'format', usage, ms: done() };
  usage.outputTokens = estimateTokens(JSON.stringify(parsed.data));
  return { ok: true, object: parsed.data, usage, ms: done() };
}
