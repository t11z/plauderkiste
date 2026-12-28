import type { ModelChoice, ProviderId, UsageTask } from '@plauderkiste/shared';
import type { z } from 'zod';
import type { DigestHint, SceneHint } from '../engine/types.ts';

/**
 * The thin interface of our own over the language models (specification section 13.1):
 * "return an object following this schema for this prompt" and "list the models".
 */

export type LlmTask = UsageTask;

export type TokenUsage = {
  inputTokens: number;
  /** The part of inputTokens the provider served from its prompt cache. */
  cachedInputTokens: number;
  outputTokens: number;
  /** The provider reported nothing, so the figures were estimated from the prompt length. */
  estimated: boolean;
};

/** format: answered, but not with the object asked for. aborted: we cancelled the call ourselves. */
export type LlmProblem = 'format' | 'credentials' | 'unreachable' | 'aborted' | 'other';

/**
 * How much a model thinks before it answers. Whatever is left out stays at the provider's default.
 * Only Anthropic models take these settings so far; the other providers ignore them. A model that
 * refuses a setting is asked again without it, and from then on without it straight away.
 */
export type Reasoning = {
  /** off: the model answers without thinking first, where it allows that to be switched off. */
  thinking?: 'off';
  effort?: 'low' | 'medium' | 'high';
};

export type ObjectRequest<T> = {
  /** Rules and persona cards. Stays the same within a session, so providers can cache it. */
  system: string;
  /** Everything that changes from step to step. */
  prompt: string;
  schema: z.ZodType<T>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Where the answer is cut off, thinking included. Left out, it is the limit made for a scene. */
  maxOutputTokens?: number;
  reasoning?: Reasoning;
  /** Real providers ignore this. It tells the built-in fake which prepared scene or digest is wanted. */
  hint?: SceneHint | DigestHint;
};

export type ObjectResult<T> =
  | { ok: true; object: T; usage: TokenUsage; ms: number }
  /** cutOff: the answer ran into the output limit. It is then a "format" problem, because half an object is none. */
  | { ok: false; problem: LlmProblem; cutOff?: boolean; usage: TokenUsage; ms: number };

/** What a provider needs to be reached. Never leaves the server. */
export type Access = { apiKey: string | null; baseUrl: string | null };

export type RawModel = { id: string; name: string; created: number | null };

export class LlmFailure extends Error {
  readonly problem: LlmProblem;
  constructor(problem: LlmProblem, message: string = problem) {
    super(message);
    this.problem = problem;
  }
}

export interface LlmBackend {
  generateObject<T>(choice: ModelChoice, access: Access, request: ObjectRequest<T>): Promise<ObjectResult<T>>;
  /** Every model the provider offers right now, unfiltered. Throws LlmFailure. */
  listModels(provider: ProviderId, access: Access): Promise<RawModel[]>;
}

/** Rough and deliberately on the high side: about three characters per token. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

export function estimatedUsage<T>(request: ObjectRequest<T>): TokenUsage {
  return {
    inputTokens: estimateTokens(request.system) + estimateTokens(request.prompt),
    cachedInputTokens: 0,
    outputTokens: 0,
    estimated: true,
  };
}
