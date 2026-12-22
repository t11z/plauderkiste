import type { Scene } from '@plauderkiste/shared';
import { offerBubbles } from '../content.ts';
import type { SessionDigest } from '../engine/memory.ts';
import type { DigestHint, SceneHint } from '../engine/types.ts';
import { type Lines, serverTexts } from '../texts/index.ts';
import { estimateTokens, type ObjectRequest, type ObjectResult } from './types.ts';

/**
 * The built-in provider without a key (specification section 13.1). It returns prepared scenes,
 * so tests run without randomness and a fresh instance can be tried before a model is chosen.
 * The lines say openly that they are prepared: nobody should mistake the fake for a model.
 */

export const FAKE_MODEL = 'prepared-scenes';

function pick<T>(list: readonly T[], index: number): T {
  const item = list[((index % list.length) + list.length) % list.length];
  if (item === undefined) throw new Error('The fake provider has no line for this situation.');
  return item;
}

/**
 * What the fake does about a quest. It cannot read what the child wrote, so it takes every offer
 * as taken up and every message as a contribution. What the code judges itself, the words to type
 * and the answers to questions from the catalogue, is judged the same with the fake as with a model.
 */
function fakeQuest(
  hint: SceneHint,
  texts: Lines,
): { line: { by: string; texts: string[] } | null; quest: Scene['quest'] } {
  const cue = hint.quest;
  const none: Scene['quest'] = { state: 'none', contributionCounts: false };
  if (!cue) return { line: null, quest: none };
  const say = (...lines: string[]) => ({
    by: cue.by,
    texts: lines.map((text) => text.replaceAll('{child}', hint.childName)),
  });
  const judged = hint.event.type === 'child-wrote';
  switch (cue.kind) {
    case 'offer':
      // Word for word from the catalogue, in bubbles that are short enough for every reading level.
      return { line: say(...offerBubbles(cue.offer)), quest: { state: 'offered', contributionCounts: false } };
    case 'offered':
      if (!cue.judged) return { line: null, quest: { state: 'offered', contributionCounts: false } };
      return { line: say(texts.quest.taken), quest: { state: 'active', contributionCounts: cue.adds === null } };
    case 'active':
      if (!cue.judged) return { line: null, quest: { state: 'active', contributionCounts: false } };
      return {
        line: say(cue.done + 1 >= cue.of ? texts.quest.done : texts.quest.next),
        quest: { state: 'active', contributionCounts: true },
      };
    case 'words': {
      const verdict = cue.verdict;
      const active: Scene['quest'] = { state: 'active', contributionCounts: false };
      if (!judged || verdict === null || verdict.result === 'other') return { line: null, quest: active };
      if (verdict.result === 'exact') return { line: say(texts.quest.wordsDone), quest: none };
      return verdict.completed
        ? { line: say(texts.quest.wordsOpen), quest: none }
        : { line: say(texts.quest.wordsAgain), quest: active };
    }
    case 'round': {
      const verdict = cue.verdict;
      const active: Scene['quest'] = { state: 'active', contributionCounts: false };
      if (!judged || verdict === null) return { line: null, quest: active };
      const first =
        verdict.result === 'right'
          ? texts.quest.right
          : verdict.result === 'told'
            ? texts.quest.told.replaceAll('{answer}', verdict.answer)
            : texts.quest.again;
      return verdict.completed
        ? { line: say(first, texts.quest.roundsDone), quest: none }
        : { line: say(first), quest: active };
    }
    case 'answer':
      return { line: say(texts.quest.answer), quest: none };
  }
}

export function fakeScene(hint: SceneHint): Scene {
  const { cast, event, turn } = hint;
  const texts = serverTexts(hint.language).demo;
  // Whoever the child clicked answers first. In a greeting or an arrival the host of the place does.
  // Whoever got something to wear is the first to say so.
  const asked = event.type === 'child-wrote' ? event.to : event.type === 'decorated' ? event.wearer : hint.host;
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
  const written =
    event.type === 'session-start'
      ? event.firstVisit
        ? texts.first
        : back
      : event.type === 'arrived'
        ? [opening, newcomer ? texts.newcomer : second].flatMap((line) => line ?? [])
        : event.type === 'decorated'
          ? event.wearer
            ? texts.worn
            : texts.decorated
          : event.type === 'idle'
            ? pick(texts.idle, event.count - 1)
            : event.type === 'reaction'
              ? texts.reaction
              : quietIsSecond && answer.length < 2
                ? pick(texts.wrote, turn + 1)
                : answer;
  // Near the end of the day the last word of a scene is a first goodbye. Once the time is used
  // up, a scene is one short answer: the goodbye itself is the room's own line.
  const lines =
    hint.closing === 'soon'
      ? [...written.slice(0, Math.max(written.length - 1, 1)), texts.winding]
      : hint.closing === 'now'
        ? written.slice(0, 1)
        : written;
  const fill = (text: string) =>
    text
      .replaceAll('{child}', hint.childName)
      .replaceAll('{place}', hint.place)
      .replaceAll('{last}', hint.lastVisit ?? '')
      .replaceAll('{a}', a.name)
      .replaceAll('{b}', b.name)
      .replaceAll('{emoji}', event.type === 'reaction' ? event.emoji : '');
  const bubbles: Scene['bubbles'] = lines.map((line) => {
    const speaker = line.by === 0 ? a : b;
    const other = line.by === 0 ? b : a;
    return { speaker: speaker.id, text: fill(line.text), to: line.to === 'other' ? other.id : line.to };
  });
  const quest = fakeQuest(hint, texts);
  if (quest.line !== null) {
    // What is said about the quest is the last word of the scene. An offer and the answer to a letter follow an
    // answer to the child, if they leave room for one: two bubbles are all a scene has at the slowest reading level.
    const said = quest.line.texts.map((text) => ({ speaker: quest.line?.by ?? '', text, to: 'child' as const }));
    const leads = hint.quest?.kind === 'offer' || hint.quest?.kind === 'answer';
    bubbles.splice(0, bubbles.length, ...(leads && said.length === 1 ? bubbles.slice(0, 1) : []), ...said);
  }
  return {
    bubbles,
    reactions: event.type === 'child-wrote' && turn % 3 === 0 ? [{ by: b.id, emoji: '👍' }] : [],
    quest: quest.quest,
    assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
  };
}

/** The digest of the fake: a prepared note for memory, one topic for the parents, and no facts. */
export function fakeDigest(hint: DigestHint): SessionDigest {
  const texts = serverTexts(hint.language).demo;
  const fill = (text: string) =>
    text
      .replaceAll('{child}', hint.childName)
      .replaceAll('{place}', hint.place)
      .replaceAll('{lines}', String(hint.childLines));
  return {
    episode: [{ text: fill(texts.episode), delicate: false }],
    facts: [],
    openThreads: [],
    relationNotes: [],
    parentTopics: [{ text: texts.parentTopic, delicate: false }],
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
