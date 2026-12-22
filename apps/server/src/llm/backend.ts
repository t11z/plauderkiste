import { type AnthropicProviderOptions, createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { ModelChoice, ProviderId } from '@plauderkiste/shared';
import {
  APICallError,
  generateText,
  type LanguageModel,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  RetryError,
  type SystemModelMessage,
} from 'ai';
import { FAKE_MODEL, fakeGenerate } from './fake.ts';
import {
  type Access,
  estimatedUsage,
  type LlmBackend,
  LlmFailure,
  type LlmProblem,
  type ObjectRequest,
  type ObjectResult,
  type RawModel,
  type Reasoning,
  type TokenUsage,
} from './types.ts';

/**
 * The backend that talks to the providers. The Vercel AI SDK is a library, not a service in between:
 * the server calls each provider directly, the library only spares us four different APIs.
 * The SDK does not list models, so that part uses each provider's own endpoint.
 */

const DEFAULT_TIMEOUT = 30_000;
const LIST_TIMEOUT = 10_000;
/**
 * Enough for three short bubbles even when a model reasons before it answers. Also a ceiling for cost.
 * A caller whose answer is longer than a scene names a limit of its own.
 */
const MAX_OUTPUT_TOKENS = 2000;

type Options = {
  /** Injected in tests. */
  fetch?: typeof fetch;
  /** How long the fake provider pretends to think. */
  fakeDelayMs?: number;
  /** Repeats after a rate limit or a server error. The library waits two seconds before the first one. */
  retries?: number;
};

function requireKey(access: Access): string {
  if (!access.apiKey) throw new LlmFailure('credentials', 'No API key is set for this provider.');
  return access.apiKey;
}

function requireBaseUrl(access: Access): string {
  if (!access.baseUrl) throw new LlmFailure('unreachable', 'No address is set for the local model server.');
  return access.baseUrl;
}

function languageModel(choice: ModelChoice, access: Access, fetcher: typeof fetch | undefined): LanguageModel {
  switch (choice.provider) {
    case 'anthropic':
      return createAnthropic({ apiKey: requireKey(access), fetch: fetcher })(choice.model);
    case 'openai':
      return createOpenAI({ apiKey: requireKey(access), fetch: fetcher })(choice.model);
    case 'google':
      return createGoogleGenerativeAI({ apiKey: requireKey(access), fetch: fetcher })(choice.model);
    case 'ollama':
      // Ollama serves an OpenAI-compatible API below /v1 and needs no key.
      return createOpenAICompatible({
        name: 'ollama',
        baseURL: `${requireBaseUrl(access)}/v1`,
        supportsStructuredOutputs: true,
        fetch: fetcher,
      })(choice.model);
    case 'fake':
      throw new Error('The fake provider is not a language model.');
  }
}

function instructions(choice: ModelChoice, system: string): string | SystemModelMessage {
  // Anthropic caches a prompt prefix only where it is marked. The other providers do it on their own.
  if (choice.provider !== 'anthropic') return system;
  return { role: 'system', content: system, providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } };
}

/** Thinking counts as output and as waiting time. Nothing is sent unless the caller names a setting. */
function reasoningOptions(choice: ModelChoice, reasoning: Reasoning | undefined) {
  if (choice.provider !== 'anthropic' || !reasoning) return {};
  const anthropic = {
    ...(reasoning.thinking === 'off' ? { thinking: { type: 'disabled' as const } } : {}),
    ...(reasoning.effort ? { effort: reasoning.effort } : {}),
  } satisfies AnthropicProviderOptions;
  return Object.keys(anthropic).length > 0 ? { providerOptions: { anthropic } } : {};
}

/** "Bad request": the provider understood the call and refuses something in it. */
function isRefusedRequest(error: unknown): boolean {
  if (RetryError.isInstance(error)) return isRefusedRequest(error.lastError);
  return APICallError.isInstance(error) && error.statusCode === 400;
}

function classify(error: unknown): LlmProblem {
  if (error instanceof LlmFailure) return error.problem;
  if (RetryError.isInstance(error)) return classify(error.lastError);
  if (NoObjectGeneratedError.isInstance(error)) return 'format';
  if (APICallError.isInstance(error)) {
    if (error.statusCode === 401 || error.statusCode === 403) return 'credentials';
    if (error.statusCode === undefined || error.statusCode >= 500 || error.statusCode === 429) return 'unreachable';
    return 'other';
  }
  const name = error instanceof Error ? error.name : '';
  if (name === 'TimeoutError' || name === 'AbortError' || error instanceof TypeError) return 'unreachable';
  return 'other';
}

function reportedUsage(usage: {
  inputTokens?: number | undefined;
  outputTokens?: number | undefined;
  inputTokenDetails?: { cacheReadTokens?: number | undefined } | undefined;
}): TokenUsage | null {
  if (usage.inputTokens === undefined && usage.outputTokens === undefined) return null;
  return {
    inputTokens: usage.inputTokens ?? 0,
    cachedInputTokens: usage.inputTokenDetails?.cacheReadTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
    estimated: false,
  };
}

async function getJson(fetcher: typeof fetch, url: string, headers: Record<string, string>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, { headers, signal: AbortSignal.timeout(LIST_TIMEOUT), redirect: 'error' });
  } catch {
    throw new LlmFailure('unreachable');
  }
  if (response.status === 401 || response.status === 403) throw new LlmFailure('credentials');
  if (!response.ok) throw new LlmFailure(response.status >= 500 ? 'unreachable' : 'other');
  try {
    return await response.json();
  } catch {
    throw new LlmFailure('other');
  }
}

const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    : [];
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const seconds = (value: unknown): number | null => {
  if (typeof value === 'number') return value;
  const parsed = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
};

async function listModels(fetcher: typeof fetch, provider: ProviderId, access: Access): Promise<RawModel[]> {
  switch (provider) {
    case 'anthropic': {
      const data = (await getJson(fetcher, 'https://api.anthropic.com/v1/models?limit=1000', {
        'x-api-key': requireKey(access),
        'anthropic-version': '2023-06-01',
      })) as { data?: unknown };
      return list(data.data).flatMap((model) => {
        const id = text(model.id);
        return id ? [{ id, name: text(model.display_name) ?? id, created: seconds(model.created_at) }] : [];
      });
    }
    case 'openai': {
      const data = (await getJson(fetcher, 'https://api.openai.com/v1/models', {
        authorization: `Bearer ${requireKey(access)}`,
      })) as { data?: unknown };
      return list(data.data).flatMap((model) => {
        const id = text(model.id);
        return id ? [{ id, name: id, created: seconds(model.created) }] : [];
      });
    }
    case 'google': {
      const data = (await getJson(fetcher, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
        'x-goog-api-key': requireKey(access),
      })) as { models?: unknown };
      return list(data.models).flatMap((model) => {
        const id = text(model.name)?.replace(/^models\//, '');
        const methods = Array.isArray(model.supportedGenerationMethods) ? model.supportedGenerationMethods : [];
        if (!id || !methods.includes('generateContent')) return [];
        return [{ id, name: text(model.displayName) ?? id, created: null }];
      });
    }
    case 'ollama': {
      const data = (await getJson(fetcher, `${requireBaseUrl(access)}/api/tags`, {})) as { models?: unknown };
      return list(data.models).flatMap((model) => {
        const id = text(model.name);
        return id ? [{ id, name: id, created: seconds(model.modified_at) }] : [];
      });
    }
    case 'fake':
      return [{ id: FAKE_MODEL, name: FAKE_MODEL, created: null }];
  }
}

export function createBackend(options: Options = {}): LlmBackend {
  const fetcher = options.fetch;
  /**
   * Models that refused a call with a thinking setting and answered the same call without one.
   * Older models take no effort level. They are asked without a setting until the server restarts,
   * so parents can choose any model the provider lists.
   */
  const withoutReasoning = new Set<string>();
  return {
    async generateObject<T>(choice: ModelChoice, access: Access, request: ObjectRequest<T>): Promise<ObjectResult<T>> {
      if (choice.provider === 'fake') return fakeGenerate(request, options.fakeDelayMs ?? 700);
      const started = Date.now();
      const timeout = AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT);
      const model = `${choice.provider}/${choice.model}`;
      const ask = (reasoning: ReturnType<typeof reasoningOptions>) =>
        generateText({
          model: languageModel(choice, access, fetcher),
          instructions: instructions(choice, request.system),
          prompt: request.prompt,
          output: Output.object({ schema: request.schema }),
          abortSignal: request.signal ? AbortSignal.any([request.signal, timeout]) : timeout,
          maxOutputTokens: request.maxOutputTokens ?? MAX_OUTPUT_TOKENS,
          // One repeat for a rate limit or a hiccup. Sampling parameters are left alone: newer models reject them.
          maxRetries: options.retries ?? 1,
          ...reasoning,
        });
      try {
        const reasoning = withoutReasoning.has(model) ? {} : reasoningOptions(choice, request.reasoning);
        const result = await ask(reasoning).catch(async (error: unknown) => {
          if (!('providerOptions' in reasoning) || !isRefusedRequest(error)) throw error;
          const plain = await ask({});
          // Only now is it known that the setting was what the provider refused.
          withoutReasoning.add(model);
          return plain;
        });
        const usage = reportedUsage(result.usage) ?? estimatedUsage(request);
        const ms = Date.now() - started;
        try {
          return { ok: true, object: result.output, usage, ms };
        } catch (error) {
          // The model stopped before it wrote a word of the answer: it declined, or its thinking used
          // the limit up. The provider charges for that, so the figures it reported are kept.
          if (!NoOutputGeneratedError.isInstance(error)) throw error;
          return { ok: false, problem: 'format', cutOff: result.finishReason === 'length', usage, ms };
        }
      } catch (error) {
        const ms = Date.now() - started;
        // Our own cancellation is not a failure of the provider.
        if (request.signal?.aborted) return { ok: false, problem: 'aborted', usage: estimatedUsage(request), ms };
        const answered = NoObjectGeneratedError.isInstance(error) ? error : null;
        const usage = answered?.usage ? reportedUsage(answered.usage) : null;
        return {
          ok: false,
          problem: classify(error),
          cutOff: answered?.finishReason === 'length',
          usage: usage ?? estimatedUsage(request),
          ms,
        };
      }
    },
    listModels: (provider, access) => listModels(fetcher ?? fetch, provider, access),
  };
}
