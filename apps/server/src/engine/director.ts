import type { Child, Helpline, RoomMessage, Scene } from '@plauderkiste/shared';
import { sceneSchema } from '@plauderkiste/shared/schemas';
import { type Backdrop, type Occasion, type Persona, personaText } from '../content.ts';
import type { LlmService } from '../llm/service.ts';
import type { LlmProblem, LlmTask, Reasoning } from '../llm/types.ts';
import type { Memory } from '../memory-store.ts';
import { buildPrompt, catchphrasesOf, RETRY_NOTE } from './prompt.ts';
import type { QuestCue } from './quests.ts';
import { applyHardRules, limitCatchphrases } from './rules.ts';
import type { Closing, SceneEvent } from './types.ts';

/**
 * One conversational step: prompt, model call, hard rules, one retry, fallback line
 * (specification sections 5.1 and 5.5).
 */

export type DirectorInput = {
  cast: readonly Persona[];
  backdrop: Backdrop;
  /** The occasion the server drew for this scene, or none. */
  occasion?: Occasion | null;
  personas?: ReadonlyMap<string, Persona>;
  child: Child;
  now: number;
  history: readonly RoomMessage[];
  /** When the running session began: the director reads no older lines (section 7.1). */
  since?: number;
  memory?: Memory;
  backdrops?: ReadonlyMap<string, Backdrop>;
  helpline?: Helpline | null;
  /** What the director is to know about a quest in this scene (section 8). */
  quest?: QuestCue | null;
  /** The day's time is nearly or fully used up (section 4.6). */
  closing?: Closing | null;
  event: SceneEvent;
  turn?: number;
  signal?: AbortSignal;
  /** A number from 0 up to, but not including, 1. Chooses the fallback line and its speaker. */
  random: () => number;
  task?: LlmTask;
  /**
   * Left out in the room: the director's own setting applies (DIRECTOR_REASONING). The measurement
   * compares settings with it; an empty object leaves everything to the provider.
   */
  reasoning?: Reasoning;
  /** Null for calls that belong to no child, such as the test call. */
  usageChildId?: string | null;
};

export type DirectorResult =
  /** We cancelled the call ourselves because the child wrote again. Nothing is shown. */
  | { kind: 'aborted' }
  | {
      kind: 'scene';
      scene: Scene;
      /** fallback: the model delivered nothing usable and a character says a prepared line instead. */
      source: 'model' | 'fallback';
      /** What went wrong, also when a retry then succeeded. null if the first answer was fine. */
      problem: LlmProblem | null;
      /** Time the model took for the answer that was used, or for the last attempt. */
      ms: number;
      attempts: number;
      /** Bubbles from which the room took a catchphrase the director was not meant to use. */
      catchphrasesCut: number;
      /** The character the prompt gave a bubble because it had been quiet, whether or not it then spoke. */
      quiet: string | null;
    };

/**
 * How much the director thinks before it writes. With the provider's default the default model
 * thought in a third to two thirds of the steps and took 3 to 8 seconds for them. At low effort a
 * scene is ready in about half the time and at two thirds of the cost, and the delicate answers
 * read the same. With thinking switched off, every fourth scene asked more than one question
 * (Appendix D, comparison of settings).
 */
export const DIRECTOR_REASONING: Reasoning = { effort: 'low' };

/** True if the provider itself failed, as opposed to answering with something unusable. */
export function isProviderFailure(problem: LlmProblem | null): boolean {
  return problem === 'credentials' || problem === 'unreachable' || problem === 'other';
}

/**
 * Characters react to a message of the child with an emoji now and then, never to two in a row.
 * Models like to put one under every message, and then it means nothing.
 */
export function mayReact(input: Pick<DirectorInput, 'history' | 'event'>): boolean {
  if (input.event.type !== 'child-wrote') return false;
  let index = input.history.length - 1;
  // The newest lines of the child are the ones this scene answers.
  while (index >= 0 && input.history[index]?.author === 'child') index--;
  for (; index >= 0; index--) {
    const message = input.history[index];
    if (message?.author === 'child') return !message.reactions.some((reaction) => reaction.by !== 'child');
  }
  return true;
}

function pick<T>(list: readonly T[], random: () => number): T {
  const item = list[Math.min(Math.floor(random() * list.length), list.length - 1)];
  if (item === undefined) throw new Error('Nothing to choose from.');
  return item;
}

export function fallbackScene(input: Pick<DirectorInput, 'cast' | 'child' | 'event' | 'random'>): Scene {
  const addressed = input.event.type === 'child-wrote' ? input.event.to : null;
  const speaker = input.cast.find((persona) => persona.id === addressed) ?? pick(input.cast, input.random);
  const { text } = personaText(speaker, input.child.language);
  return {
    bubbles: [{ speaker: speaker.id, text: pick(text.fallbacks, input.random), to: 'child' }],
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
  };
}

export async function direct(llm: LlmService, input: DirectorInput): Promise<DirectorResult> {
  const castIds = input.cast.map((persona) => persona.id);
  const { system, prompt, hint, rested, quiet } = buildPrompt(input);
  const catchphrases = {
    phrases: catchphrasesOf(input.cast, input.child.language),
    rested,
    locale: input.child.language,
  };
  const schema = sceneSchema(castIds);
  const childId = input.usageChildId === undefined ? input.child.id : input.usageChildId;
  const rules = { castIds, readingLevel: input.child.readingLevel, reactions: mayReact(input) };
  let problem: LlmProblem | null = null;
  let ms = 0;
  let attempts = 0;

  for (let attempt = 1; attempt <= 2; attempt++) {
    attempts = attempt;
    const result = await llm.generate(input.task ?? 'dialogue', childId, {
      system,
      prompt: attempt === 1 ? prompt : prompt + RETRY_NOTE,
      schema,
      signal: input.signal,
      reasoning: input.reasoning ?? DIRECTOR_REASONING,
      hint,
    });
    ms = result.ms;
    if (!result.ok && result.problem === 'aborted') return { kind: 'aborted' };
    if (result.ok) {
      const scene = applyHardRules(result.object as Scene, rules);
      if (scene) {
        const { bubbles, cut } = limitCatchphrases(scene.bubbles, catchphrases);
        return {
          kind: 'scene',
          scene: { ...scene, bubbles },
          source: 'model',
          problem,
          ms,
          attempts: attempt,
          catchphrasesCut: cut,
          quiet,
        };
      }
      problem = 'format';
    } else {
      problem = result.problem;
      // Asking again helps against a malformed answer, not against a provider that does not answer.
      if (isProviderFailure(problem)) break;
    }
  }
  return {
    kind: 'scene',
    scene: fallbackScene(input),
    source: 'fallback',
    problem,
    ms,
    attempts,
    catchphrasesCut: 0,
    quiet,
  };
}
