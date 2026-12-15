import {
  type LlmSettings,
  type ModelChoice,
  type ModelInfo,
  PROVIDERS,
  type ProviderId,
  type ProviderStatus,
} from '@plauderkiste/shared';
import type { ModelRules } from '../content.ts';
import type { Db } from '../db.ts';
import * as rooms from '../room-store.ts';
import type { Vault } from '../vault.ts';
import { FAKE_MODEL } from './fake.ts';
import {
  type Access,
  estimatedUsage,
  type LlmBackend,
  LlmFailure,
  type LlmTask,
  type ObjectRequest,
  type ObjectResult,
  type RawModel,
} from './types.ts';

/**
 * Which provider and model the instance uses, where its keys come from, and every call to a model.
 * All calls go through generate(), so usage is counted in one place (specification section 11.3).
 */

type Env = Record<string, string | undefined>;

const KEY_VARIABLES: Partial<Record<ProviderId, string>> = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
};
const OLLAMA_VARIABLE = 'OLLAMA_BASE_URL';
const SELECTION = 'llm.selection';
const OLLAMA_URL = 'llm.ollama-url';

export const DEMO_CHOICE: ModelChoice = { provider: 'fake', model: FAKE_MODEL };

/** Accepts what people type as the address of a local model server and returns it without a trailing slash. */
export function normalizeBaseUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

function matches(patterns: readonly string[], id: string): boolean {
  return patterns.some((pattern) => new RegExp(pattern, 'i').test(id));
}

/** Filters a provider's list to text models, marks the small class and puts it first, newest on top. */
export function sortModels(models: readonly RawModel[], rules: ModelRules): ModelInfo[] {
  const natural = new Intl.Collator('en', { numeric: true });
  return models
    .filter((model) => rules.include.length === 0 || matches(rules.include, model.id))
    .filter((model) => !matches(rules.exclude, model.id))
    .map((model) => ({ ...model, recommended: matches(rules.recommended, model.id) }))
    .sort(
      (a, b) =>
        Number(b.recommended) - Number(a.recommended) ||
        (b.created ?? 0) - (a.created ?? 0) ||
        natural.compare(b.id, a.id),
    )
    .map(({ id, name, recommended }) => ({ id, name, recommended }));
}

export type LlmService = ReturnType<typeof createLlmService>;

export function createLlmService(deps: {
  db: Db;
  vault: Vault;
  backend: LlmBackend;
  rules: Record<ProviderId, ModelRules>;
  now: () => number;
  env?: Env;
}) {
  const { db, vault, backend, rules, now } = deps;
  const env = deps.env ?? process.env;

  function keyOf(provider: ProviderId): { key: string; source: 'environment' | 'stored' } | null {
    const variable = KEY_VARIABLES[provider];
    if (!variable) return null;
    // What the operator sets in the environment wins over what was entered in the parent area.
    const fromEnv = env[variable]?.trim();
    if (fromEnv) return { key: fromEnv, source: 'environment' };
    const sealed = rooms.getSealedKey(db, provider);
    const key = sealed ? vault.open(`provider-key:${provider}`, sealed) : null;
    return key ? { key, source: 'stored' } : null;
  }

  function ollamaUrl(): string | null {
    const fromEnv = env[OLLAMA_VARIABLE] ? normalizeBaseUrl(env[OLLAMA_VARIABLE]) : null;
    return fromEnv ?? rooms.getSetting<string>(db, OLLAMA_URL);
  }

  function access(provider: ProviderId): Access {
    return { apiKey: keyOf(provider)?.key ?? null, baseUrl: provider === 'ollama' ? ollamaUrl() : null };
  }

  function status(provider: ProviderId): ProviderStatus {
    const needsKey = provider in KEY_VARIABLES;
    const keySource = keyOf(provider)?.source ?? null;
    const baseUrl = provider === 'ollama' ? ollamaUrl() : null;
    const ready = provider === 'fake' || (provider === 'ollama' ? baseUrl !== null : keySource !== null);
    return { id: provider, ready, keySource, needsKey, baseUrl, termsUrl: rules[provider].termsUrl };
  }

  function selection(): ModelChoice | null {
    return rooms.getSetting<ModelChoice>(db, SELECTION);
  }

  return {
    settings(): LlmSettings {
      return { providers: PROVIDERS.map(status), selection: selection() };
    },

    /** The model in use. Until parents choose one, the built-in fake plays prepared scenes. */
    current(): ModelChoice {
      return selection() ?? DEMO_CHOICE;
    },

    storeKey(provider: ProviderId, key: string): void {
      if (!(provider in KEY_VARIABLES)) throw new LlmFailure('other', 'This provider takes no key.');
      rooms.setSealedKey(db, provider, vault.seal(`provider-key:${provider}`, key), now());
    },

    removeKey(provider: ProviderId): boolean {
      return rooms.deleteSealedKey(db, provider);
    },

    setOllamaUrl(url: string | null): void {
      if (url === null) rooms.deleteSetting(db, OLLAMA_URL);
      else rooms.setSetting(db, OLLAMA_URL, url);
    },

    /** Everything the provider offers right now, filtered to text models. Throws LlmFailure. */
    async models(provider: ProviderId): Promise<ModelInfo[]> {
      if (!status(provider).ready) throw new LlmFailure('credentials');
      return sortModels(await backend.listModels(provider, access(provider)), rules[provider]);
    },

    select(choice: ModelChoice | null): void {
      if (choice === null) rooms.deleteSetting(db, SELECTION);
      else rooms.setSetting(db, SELECTION, choice);
    },

    async generate<T>(
      task: LlmTask,
      childId: string | null,
      request: ObjectRequest<T>,
      choice: ModelChoice = selection() ?? DEMO_CHOICE,
    ): Promise<ObjectResult<T>> {
      let result: ObjectResult<T>;
      if (!status(choice.provider).ready) {
        // Nothing was sent, so nothing was used.
        return { ok: false, problem: 'credentials', usage: { ...estimatedUsage(request), inputTokens: 0 }, ms: 0 };
      }
      try {
        result = await backend.generateObject(choice, access(choice.provider), request);
      } catch (error) {
        const problem = error instanceof LlmFailure ? error.problem : 'other';
        result = { ok: false, problem, usage: estimatedUsage(request), ms: 0 };
      }
      rooms.addUsage(db, {
        day: rooms.localDay(now()),
        childId,
        task,
        provider: choice.provider,
        model: choice.model,
        ...result.usage,
      });
      return result;
    },
  };
}
