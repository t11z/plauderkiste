import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Scene } from '@plauderkiste/shared';
import { sceneSchema } from '@plauderkiste/shared/schemas';
import { afterEach, describe, expect, it } from 'vitest';
import { loadContent } from '../src/content.ts';
import { migrate, openDb } from '../src/db.ts';
import { createBackend } from '../src/llm/backend.ts';
import { createLlmService, DEMO_CHOICE, normalizeBaseUrl, sortModels } from '../src/llm/service.ts';
import type { ObjectRequest } from '../src/llm/types.ts';
import * as rooms from '../src/room-store.ts';
import { memoryVault } from '../src/vault.ts';
import { answer, CONTENT_DIR, scriptedBackend } from './helpers.ts';

const content = loadContent(CONTENT_DIR);
const NOW = Date.UTC(2026, 0, 5, 12);
const KEY = 'sk-test-0123456789abcdef';

const SCENE: Scene = {
  bubbles: [{ speaker: 'bolle', text: 'Hallo Kim!', to: 'child' }],
  reactions: [],
  quest: { state: 'none', contributionCounts: false },
  assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
};

const request = (signal?: AbortSignal): ObjectRequest<Scene> => ({
  system: 'You direct a room.',
  prompt: 'The child came in.',
  schema: sceneSchema(['bolle', 'pixel']) as ObjectRequest<Scene>['schema'],
  ...(signal ? { signal } : {}),
});

function service(env: Record<string, string | undefined> = {}) {
  const db = openDb(':memory:');
  migrate(db);
  const llm = scriptedBackend();
  const vault = memoryVault();
  const make = (withEnv = env) =>
    createLlmService({ db, vault, backend: llm.backend, rules: content.models, now: () => NOW, env: withEnv });
  return { db, llm, make, service: make() };
}

const usageRows = (db: ReturnType<typeof openDb>) =>
  db
    .prepare(
      'SELECT child_id, task, provider, model, calls, estimated_calls, input_tokens, output_tokens FROM usage ORDER BY task',
    )
    .all();

describe('address of a local model server', () => {
  it('is tidied up and kept to plain http and https addresses', () => {
    expect(normalizeBaseUrl(' http://ollama:11434/ ')).toBe('http://ollama:11434');
    expect(normalizeBaseUrl('https://models.example/base//')).toBe('https://models.example/base');
    expect(normalizeBaseUrl('ollama:11434')).toBeNull();
    expect(normalizeBaseUrl('file:///etc/passwd')).toBeNull();
    expect(normalizeBaseUrl('http://user:secret@ollama:11434')).toBeNull();
    expect(normalizeBaseUrl('http://ollama:11434/?x=1')).toBeNull();
    expect(normalizeBaseUrl('not an address')).toBeNull();
  });
});

describe('model lists', () => {
  it('offer every text model, the small class first and the newest on top', () => {
    const listed = sortModels(
      [
        { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', created: 300 },
        { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', created: 100 },
        { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', created: 310 },
        { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', created: 320 },
      ],
      content.models.anthropic,
    );
    expect(listed.map((model) => [model.id, model.recommended])).toEqual([
      ['claude-haiku-5-5', true],
      ['claude-haiku-4-5', true],
      ['claude-sonnet-5-5', false],
      ['claude-opus-5-5', false],
    ]);
  });

  it('leave out what cannot hold a conversation', () => {
    const ids = (provider: 'openai' | 'google' | 'ollama', names: string[]) =>
      sortModels(
        names.map((id) => ({ id, name: id, created: null })),
        content.models[provider],
      ).map((model) => model.id);

    expect(
      ids('openai', [
        'gpt-5.2',
        'gpt-5.2-mini',
        'gpt-4o-mini-tts',
        'gpt-4o-realtime-preview',
        'text-embedding-3-large',
        'gpt-image-1',
        'omni-moderation-latest',
        'whisper-1',
        'o4-mini',
      ]),
    ).toEqual(['gpt-5.2-mini', 'o4-mini', 'gpt-5.2']);
    // The small class of OpenAI has had two names. Both are put first.
    expect(ids('openai', ['gpt-6-sol', 'gpt-6-luna', 'gpt-5.6-luna', 'gpt-5.4-mini', 'gpt-6-astra'])).toEqual([
      'gpt-6-luna',
      'gpt-5.6-luna',
      'gpt-5.4-mini',
      'gpt-6-sol',
      'gpt-6-astra',
    ]);
    expect(ids('google', ['gemini-3.0-flash', 'gemini-3.0-pro', 'gemini-embedding-001', 'veo-3', 'imagen-4'])).toEqual([
      'gemini-3.0-flash',
      'gemini-3.0-pro',
    ]);
    // What listens, draws, films or only decides carries the same first name as the text models.
    expect(
      ids('google', [
        'gemini-4-carbon',
        'gemini-nano-banana-3',
        'gemini-omni-1.2-flash',
        'gemini-transcribe-1',
        'gemini-decision-2',
        'gemini-live-1',
        'gemini-3.8-flash-tts',
        'gemini-3.8-flash',
      ]),
    ).toEqual(['gemini-3.8-flash', 'gemini-4-carbon']);
    expect(ids('ollama', ['llama3.3:latest', 'nomic-embed-text:latest', 'qwen3:8b'])).toEqual([
      'qwen3:8b',
      'llama3.3:latest',
    ]);
  });
});

describe('provider keys', () => {
  it('are stored sealed and reported only by where they come from', () => {
    const { db, service: llm } = service();
    expect(llm.settings().providers.find((entry) => entry.id === 'anthropic')).toEqual({
      id: 'anthropic',
      ready: false,
      keySource: null,
      needsKey: true,
      baseUrl: null,
      termsUrl: content.models.anthropic.termsUrl,
    });

    llm.storeKey('anthropic', KEY);
    expect(llm.settings().providers.find((entry) => entry.id === 'anthropic')).toMatchObject({
      ready: true,
      keySource: 'stored',
    });
    expect(JSON.stringify(llm.settings())).not.toContain(KEY);
    const stored = rooms.getSealedKey(db, 'anthropic');
    expect(stored && Buffer.from(stored).includes(KEY)).toBe(false);

    expect(llm.removeKey('anthropic')).toBe(true);
    expect(llm.removeKey('anthropic')).toBe(false);
    expect(llm.settings().providers.find((entry) => entry.id === 'anthropic')?.ready).toBe(false);
    expect(() => llm.storeKey('ollama', KEY)).toThrow();
  });

  it('from the environment win over stored ones', async () => {
    const { llm, make, service: stored } = service();
    stored.storeKey('openai', KEY);
    const withEnv = make({ OPENAI_API_KEY: ' sk-from-the-environment ', ANTHROPIC_API_KEY: '  ' });
    expect(withEnv.settings().providers.find((entry) => entry.id === 'openai')?.keySource).toBe('environment');
    expect(withEnv.settings().providers.find((entry) => entry.id === 'anthropic')?.ready).toBe(false);

    await withEnv.generate('dialogue', null, request(), { provider: 'openai', model: 'gpt-5.2-mini' });
    await stored.generate('dialogue', null, request(), { provider: 'openai', model: 'gpt-5.2-mini' });
    expect(llm.calls.map((call) => call.access.apiKey)).toEqual(['sk-from-the-environment', KEY]);
  });

  it('that no longer open with the instance key count as missing', () => {
    const { db, llm } = service();
    const first = createLlmService({
      db,
      vault: memoryVault(),
      backend: llm.backend,
      rules: content.models,
      now: () => NOW,
      env: {},
    });
    first.storeKey('google', KEY);
    const afterKeyLoss = createLlmService({
      db,
      vault: memoryVault(),
      backend: llm.backend,
      rules: content.models,
      now: () => NOW,
      env: {},
    });
    expect(afterKeyLoss.settings().providers.find((entry) => entry.id === 'google')).toMatchObject({
      ready: false,
      keySource: null,
    });
  });
});

describe('local model server', () => {
  it('is ready once it has an address, from the parent area or the environment', () => {
    const { make, service: llm } = service();
    const ollama = (instance = llm) => instance.settings().providers.find((entry) => entry.id === 'ollama');
    expect(ollama()).toMatchObject({ ready: false, needsKey: false, baseUrl: null });
    llm.setOllamaUrl('http://ollama:11434');
    expect(ollama()).toMatchObject({ ready: true, baseUrl: 'http://ollama:11434' });
    expect(ollama(make({ OLLAMA_BASE_URL: 'http://gpu-box:11434/' }))?.baseUrl).toBe('http://gpu-box:11434');
    llm.setOllamaUrl(null);
    expect(ollama()?.ready).toBe(false);
  });
});

describe('model in use', () => {
  it('is the built-in fake until parents choose one', async () => {
    const { llm, service: instance } = service();
    expect(instance.settings().selection).toBeNull();
    expect(instance.current()).toEqual(DEMO_CHOICE);
    await instance.generate('dialogue', null, request());
    expect(llm.calls[0]?.choice).toEqual(DEMO_CHOICE);

    instance.storeKey('anthropic', KEY);
    instance.select({ provider: 'anthropic', model: 'claude-haiku-5-5' });
    expect(instance.current()).toEqual({ provider: 'anthropic', model: 'claude-haiku-5-5' });
    await instance.generate('dialogue', null, request());
    expect(llm.calls[1]).toMatchObject({
      choice: { provider: 'anthropic', model: 'claude-haiku-5-5' },
      access: { apiKey: KEY, baseUrl: null },
    });
    instance.select(null);
    expect(instance.current()).toEqual(DEMO_CHOICE);
  });

  it('lists what a provider offers only when the provider is set up', async () => {
    const { llm, service: instance } = service();
    await expect(instance.models('anthropic')).rejects.toMatchObject({ problem: 'credentials' });
    instance.storeKey('anthropic', KEY);
    llm.models.set('anthropic', [
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', created: 1 },
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', created: 2 },
    ]);
    expect(await instance.models('anthropic')).toEqual([
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', recommended: true },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', recommended: false },
    ]);
    expect(await instance.models('fake')).toEqual([
      { id: 'prepared-scenes', name: 'prepared-scenes', recommended: false },
    ]);
  });
});

describe('usage', () => {
  it('is counted for every call, by day, child, task and model, failed calls included', async () => {
    const { db, llm, service: instance } = service();
    llm.next(answer.ok(SCENE), answer.fail('format'), answer.ok(SCENE));
    await instance.generate('dialogue', 'child-1', request());
    await instance.generate('dialogue', 'child-1', request());
    await instance.generate('test', null, request());

    expect(usageRows(db)).toEqual([
      {
        child_id: 'child-1',
        task: 'dialogue',
        provider: 'fake',
        model: 'prepared-scenes',
        calls: 2,
        estimated_calls: 0,
        input_tokens: 200,
        output_tokens: 20,
      },
      {
        child_id: '',
        task: 'test',
        provider: 'fake',
        model: 'prepared-scenes',
        calls: 1,
        estimated_calls: 0,
        input_tokens: 100,
        output_tokens: 20,
      },
    ]);
    expect(db.prepare('SELECT DISTINCT day FROM usage').all()).toEqual([{ day: rooms.localDay(NOW) }]);
  });

  it('is estimated when the backend breaks, and nothing is counted when nothing was sent', async () => {
    const { db, llm, service: instance } = service();
    const unready = await instance.generate('dialogue', 'child-1', request(), {
      provider: 'anthropic',
      model: 'claude-haiku-5-5',
    });
    expect(unready).toMatchObject({ ok: false, problem: 'credentials' });
    expect(llm.calls).toHaveLength(0);
    expect(usageRows(db)).toEqual([]);

    llm.next(() => {
      throw new Error('socket hang up');
    });
    expect(await instance.generate('dialogue', 'child-1', request())).toMatchObject({ ok: false, problem: 'other' });
    expect(usageRows(db)).toMatchObject([{ calls: 1, estimated_calls: 1, output_tokens: 0 }]);
  });

  it('of a deleted profile stays in the household total', async () => {
    const { db, service: instance } = service();
    await instance.generate('dialogue', 'child-1', request());
    await instance.generate('dialogue', 'child-1', request());
    await instance.generate('dialogue', null, request());
    rooms.detachUsage(db, 'child-1');
    expect(usageRows(db)).toMatchObject([{ child_id: '', task: 'dialogue', calls: 3 }]);
  });
});

/* ------------------------------------------------------------------ on the wire */

type Recorded = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

/** Stands in for a provider's API: records what was sent and answers with what the test prepared. */
function recordingFetch(respond: (call: Recorded) => { status?: number; body: unknown }) {
  const calls: Recorded[] = [];
  const fetcher = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      headers[key] = value;
    });
    const call = {
      url: String(input instanceof Request ? input.url : input),
      headers,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : {},
    };
    calls.push(call);
    const { status = 200, body } = respond(call);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { calls, fetcher };
}

const SCENE_JSON = JSON.stringify(SCENE);

/** What Anthropic answers, whichever of its two ways the library asks for the object. */
function anthropicAnswer(call: { body: Record<string, unknown> }): { body: unknown } {
  const tools = Array.isArray(call.body.tools) ? (call.body.tools as { name: string }[]) : [];
  const viaTool = tools.find((tool) => tool.name === 'json');
  return {
    body: {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: 'claude-haiku-5-5',
      content: viaTool
        ? [{ type: 'tool_use', id: 'toolu_1', name: 'json', input: SCENE }]
        : [{ type: 'text', text: SCENE_JSON }],
      stop_reason: viaTool ? 'tool_use' : 'end_turn',
      stop_sequence: null,
      usage: {
        input_tokens: 1200,
        output_tokens: 80,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 900,
      },
    },
  };
}

describe('requests to the providers', () => {
  it('reach Anthropic with the key, a cacheable system prompt and no sampling parameters', async () => {
    const { calls, fetcher } = recordingFetch(anthropicAnswer);
    const result = await createBackend({ fetch: fetcher }).generateObject(
      { provider: 'anthropic', model: 'claude-haiku-5-5' },
      { apiKey: KEY, baseUrl: null },
      request(),
    );
    expect(result).toMatchObject({ ok: true, object: SCENE });
    expect(result.usage).toMatchObject({ outputTokens: 80, cachedInputTokens: 900, estimated: false });

    const [call] = calls;
    expect(call?.url).toBe('https://api.anthropic.com/v1/messages');
    expect(call?.headers['x-api-key']).toBe(KEY);
    expect(call?.body.model).toBe('claude-haiku-5-5');
    expect(call?.body.system).toEqual([
      { type: 'text', text: 'You direct a room.', cache_control: { type: 'ephemeral' } },
    ]);
    expect(call?.body.max_tokens).toBe(2000);
    for (const parameter of ['temperature', 'top_p', 'top_k']) expect(call?.body).not.toHaveProperty(parameter);
  });

  it('carry a setting for thinking to Anthropic, and only when a caller asks for one', async () => {
    const { calls, fetcher } = recordingFetch(anthropicAnswer);
    const backend = createBackend({ fetch: fetcher });
    const ask = (reasoning?: ObjectRequest<Scene>['reasoning']) =>
      backend.generateObject(
        { provider: 'anthropic', model: 'claude-haiku-5-5' },
        { apiKey: KEY, baseUrl: null },
        { ...request(), ...(reasoning ? { reasoning } : {}) },
      );
    for (const reasoning of [
      undefined,
      {},
      { thinking: 'off' },
      { effort: 'low' },
      { thinking: 'off', effort: 'high' },
    ] as const) {
      expect(await ask(reasoning)).toMatchObject({ ok: true, object: SCENE });
    }
    const [plain, empty, off, low, both] = calls.map((call) => call.body as Record<string, { effort?: string }>);
    expect(plain).not.toHaveProperty('thinking');
    expect(plain?.output_config?.effort).toBeUndefined();
    expect(empty).toEqual(plain);
    expect(off?.thinking).toEqual({ type: 'disabled' });
    expect(off?.output_config?.effort).toBeUndefined();
    expect(low).not.toHaveProperty('thinking');
    expect(low?.output_config?.effort).toBe('low');
    expect(both?.thinking).toEqual({ type: 'disabled' });
    expect(both?.output_config?.effort).toBe('high');
  });

  it('ask a model again without the setting when it refuses it, and without it from then on', async () => {
    const refuse = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'no' } } };
    const effortOf = (call: { body: Record<string, unknown> }) =>
      (call.body.output_config as { effort?: string } | undefined)?.effort;
    const { calls, fetcher } = recordingFetch((call) =>
      effortOf(call) !== undefined && call.body.model === 'claude-haiku-4-5' ? refuse : anthropicAnswer(call),
    );
    const backend = createBackend({ fetch: fetcher });
    const ask = (model: string) =>
      backend.generateObject(
        { provider: 'anthropic', model },
        { apiKey: KEY, baseUrl: null },
        { ...request(), reasoning: { effort: 'low' } },
      );
    const efforts = () => calls.map(effortOf);

    expect(await ask('claude-haiku-4-5')).toMatchObject({ ok: true, object: SCENE });
    expect(efforts()).toEqual(['low', undefined]);
    expect(await ask('claude-haiku-4-5')).toMatchObject({ ok: true, object: SCENE });
    expect(efforts()).toEqual(['low', undefined, undefined]);
    // Another model of the same provider keeps the setting.
    expect(await ask('claude-haiku-5-5')).toMatchObject({ ok: true, object: SCENE });
    expect(efforts()).toEqual(['low', undefined, undefined, 'low']);
  });

  it('do not take a refusal for the setting when the call fails without it as well', async () => {
    const refuse = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'no' } } };
    let refusing = true;
    const { calls, fetcher } = recordingFetch((call) => (refusing ? refuse : anthropicAnswer(call)));
    const backend = createBackend({ fetch: fetcher });
    const ask = (reasoning?: ObjectRequest<Scene>['reasoning']) =>
      backend.generateObject(
        { provider: 'anthropic', model: 'claude-haiku-5-5' },
        { apiKey: KEY, baseUrl: null },
        { ...request(), ...(reasoning ? { reasoning } : {}) },
      );
    expect(await ask({ effort: 'low' })).toMatchObject({ ok: false, problem: 'other' });
    expect(calls).toHaveLength(2);
    // Without a setting there is nothing to leave out, so a refusal is final at once.
    expect(await ask()).toMatchObject({ ok: false, problem: 'other' });
    expect(calls).toHaveLength(3);
    refusing = false;
    expect(await ask({ effort: 'low' })).toMatchObject({ ok: true });
    expect((calls.at(-1)?.body.output_config as { effort?: string } | undefined)?.effort).toBe('low');
  });

  it('reach OpenAI and Google with their keys and ask for the scene as structured output', async () => {
    const openai = recordingFetch(() => ({
      body: {
        id: 'resp_1',
        object: 'response',
        created_at: 1_767_600_000,
        status: 'completed',
        model: 'gpt-5.2-mini',
        output: [
          {
            type: 'message',
            id: 'msg_1',
            role: 'assistant',
            status: 'completed',
            content: [{ type: 'output_text', text: SCENE_JSON, annotations: [] }],
          },
        ],
        incomplete_details: null,
        usage: {
          input_tokens: 1000,
          input_tokens_details: { cached_tokens: 600 },
          output_tokens: 70,
          output_tokens_details: { reasoning_tokens: 0 },
          total_tokens: 1070,
        },
      },
    }));
    const viaOpenai = await createBackend({ fetch: openai.fetcher }).generateObject(
      { provider: 'openai', model: 'gpt-5.2-mini' },
      { apiKey: KEY, baseUrl: null },
      request(),
    );
    expect(viaOpenai).toMatchObject({ ok: true, object: SCENE });
    expect(viaOpenai.usage).toMatchObject({ outputTokens: 70, cachedInputTokens: 600, estimated: false });
    expect(openai.calls[0]?.url).toBe('https://api.openai.com/v1/responses');
    expect(openai.calls[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.stringify(openai.calls[0]?.body)).toContain('json_schema');
    expect(openai.calls[0]?.body).not.toHaveProperty('temperature');

    const google = recordingFetch(() => ({
      body: {
        candidates: [{ content: { role: 'model', parts: [{ text: SCENE_JSON }] }, finishReason: 'STOP', index: 0 }],
        usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 60, totalTokenCount: 960 },
      },
    }));
    const viaGoogle = await createBackend({ fetch: google.fetcher }).generateObject(
      { provider: 'google', model: 'gemini-3.0-flash' },
      { apiKey: KEY, baseUrl: null },
      request(),
    );
    expect(viaGoogle).toMatchObject({ ok: true, object: SCENE });
    expect(google.calls[0]?.url).toContain('/models/gemini-3.0-flash:generateContent');
    expect(google.calls[0]?.headers['x-goog-api-key']).toBe(KEY);
    expect(google.calls[0]?.url).not.toContain(KEY);
  });

  it('tell a rejected key, an unusable answer and a provider that is down apart', async () => {
    const attempt = async (respond: Parameters<typeof recordingFetch>[0]) => {
      const { calls, fetcher } = recordingFetch(respond);
      const result = await createBackend({ fetch: fetcher }).generateObject(
        { provider: 'anthropic', model: 'claude-haiku-5-5' },
        { apiKey: KEY, baseUrl: null },
        request(),
      );
      return { result, calls: calls.length };
    };
    const error = (type: string) => ({ type: 'error', error: { type, message: type } });

    const rejected = await attempt(() => ({ status: 401, body: error('authentication_error') }));
    expect(rejected.result).toMatchObject({ ok: false, problem: 'credentials' });
    expect(rejected.calls).toBe(1);

    const down = await attempt(() => ({ status: 529, body: error('overloaded_error') }));
    expect(down.result).toMatchObject({ ok: false, problem: 'unreachable' });
    expect(down.calls).toBe(2);

    const prose = await attempt(() => ({
      body: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-haiku-5-5',
        content: [{ type: 'text', text: 'Sure! Here is a scene for you.' }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1200, output_tokens: 9 },
      },
    }));
    expect(prose.result).toMatchObject({ ok: false, problem: 'format' });
    expect(prose.result.usage).toMatchObject({ outputTokens: 9, estimated: false });

    const noKey = await createBackend().generateObject(
      { provider: 'anthropic', model: 'claude-haiku-5-5' },
      { apiKey: null, baseUrl: null },
      request(),
    );
    expect(noKey).toMatchObject({ ok: false, problem: 'credentials' });
  });

  it('say when the output limit cut the answer off, and count what it cost', async () => {
    const cutAfter = async (content: unknown[], stopReason = 'max_tokens') => {
      const { calls, fetcher } = recordingFetch(() => ({
        body: {
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          model: 'claude-haiku-5-5',
          content,
          stop_reason: stopReason,
          stop_sequence: null,
          usage: { input_tokens: 1200, output_tokens: 6000 },
        },
      }));
      const result = await createBackend({ fetch: fetcher }).generateObject(
        { provider: 'anthropic', model: 'claude-haiku-5-5' },
        { apiKey: KEY, baseUrl: null },
        { ...request(), maxOutputTokens: 6000 },
      );
      expect(calls).toHaveLength(1);
      expect(calls[0]?.body.max_tokens).toBe(6000);
      return result;
    };
    const paid = { outputTokens: 6000, estimated: false };
    // In the middle of the object, and while the model was still thinking.
    const half = await cutAfter([{ type: 'text', text: SCENE_JSON.slice(0, 40) }]);
    expect(half).toMatchObject({ ok: false, problem: 'format', cutOff: true, usage: paid });
    const thinking = { type: 'thinking', thinking: 'Let me see.', signature: 'sig' };
    expect(await cutAfter([thinking])).toMatchObject({ ok: false, problem: 'format', cutOff: true, usage: paid });
    // A model that declines leaves nothing to read either, and was not cut off.
    expect(await cutAfter([], 'refusal')).toMatchObject({ ok: false, problem: 'format', cutOff: false, usage: paid });
  });

  it('list the models of each provider through its own endpoint', async () => {
    const { calls, fetcher } = recordingFetch((call) => {
      if (call.url.startsWith('https://api.anthropic.com/')) {
        return {
          body: {
            data: [{ id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5', created_at: '2026-09-01T00:00:00Z' }],
          },
        };
      }
      if (call.url.startsWith('https://api.openai.com/')) {
        return { body: { data: [{ id: 'gpt-5.2-mini', created: 1_767_000_000 }, { created: 1 }] } };
      }
      return {
        body: {
          models: [
            {
              name: 'models/gemini-3.0-flash',
              displayName: 'Gemini 3 Flash',
              supportedGenerationMethods: ['generateContent'],
            },
            { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
          ],
        },
      };
    });
    const backend = createBackend({ fetch: fetcher });
    const access = { apiKey: KEY, baseUrl: null };
    expect(await backend.listModels('anthropic', access)).toEqual([
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', created: Date.UTC(2026, 8, 1) / 1000 },
    ]);
    expect(await backend.listModels('openai', access)).toEqual([
      { id: 'gpt-5.2-mini', name: 'gpt-5.2-mini', created: 1_767_000_000 },
    ]);
    expect(await backend.listModels('google', access)).toEqual([
      { id: 'gemini-3.0-flash', name: 'Gemini 3 Flash', created: null },
    ]);
    expect(calls.map((call) => call.url)).toEqual([
      'https://api.anthropic.com/v1/models?limit=1000',
      'https://api.openai.com/v1/models',
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    ]);
    expect(calls[0]?.headers).toMatchObject({ 'x-api-key': KEY, 'anthropic-version': '2023-06-01' });
    expect(calls[1]?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(calls[2]?.headers['x-goog-api-key']).toBe(KEY);

    const refusing = createBackend({ fetch: recordingFetch(() => ({ status: 401, body: {} })).fetcher });
    await expect(refusing.listModels('openai', access)).rejects.toMatchObject({ problem: 'credentials' });
    const broken = createBackend({ fetch: recordingFetch(() => ({ status: 503, body: {} })).fetcher });
    await expect(broken.listModels('openai', access)).rejects.toMatchObject({ problem: 'unreachable' });
    await expect(backend.listModels('anthropic', { apiKey: null, baseUrl: null })).rejects.toMatchObject({
      problem: 'credentials',
    });
  });
});

describe('local model server over a real connection', () => {
  let server: Server | undefined;
  afterEach(async () => {
    await new Promise((done) => (server ? server.close(done) : done(null)));
    server = undefined;
  });

  /** Speaks the two endpoints of Ollama that the application uses. */
  async function modelServer(reply: (path: string, body: Record<string, unknown>) => unknown | 'hang') {
    const seen: { path: string; body: Record<string, unknown> }[] = [];
    server = createServer((incoming, outgoing) => {
      let raw = '';
      incoming.on('data', (chunk) => {
        raw += chunk;
      });
      incoming.on('end', () => {
        const body = raw ? JSON.parse(raw) : {};
        seen.push({ path: incoming.url ?? '', body });
        const answerBody = reply(incoming.url ?? '', body);
        if (answerBody === 'hang') return;
        outgoing.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answerBody));
      });
    });
    await new Promise<void>((done) => server?.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    return { seen, baseUrl: `http://127.0.0.1:${port}` };
  }

  const completion = (content: string) => ({
    id: 'chatcmpl-1',
    object: 'chat.completion',
    created: 1_767_600_000,
    model: 'qwen3:8b',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 800, completion_tokens: 50, total_tokens: 850 },
  });

  it('lists the installed models and returns a scene', async () => {
    const { seen, baseUrl } = await modelServer((path) =>
      path === '/api/tags'
        ? { models: [{ name: 'qwen3:8b', modified_at: '2026-11-01T10:00:00Z' }, { name: 'nomic-embed-text:latest' }] }
        : completion(SCENE_JSON),
    );
    const backend = createBackend();
    const access = { apiKey: null, baseUrl };
    expect((await backend.listModels('ollama', access)).map((model) => model.id)).toEqual([
      'qwen3:8b',
      'nomic-embed-text:latest',
    ]);

    const result = await backend.generateObject({ provider: 'ollama', model: 'qwen3:8b' }, access, request());
    expect(result).toMatchObject({ ok: true, object: SCENE });
    expect(result.usage).toMatchObject({ inputTokens: 800, outputTokens: 50, estimated: false });
    const sent = seen.find((entry) => entry.path === '/v1/chat/completions');
    expect(sent?.body.model).toBe('qwen3:8b');
    expect(JSON.stringify(sent?.body.response_format)).toContain('json_schema');
    expect(sent?.body).not.toHaveProperty('temperature');
  });

  it('gives up at once when the room cancels the call, and reports a server that is not there', async () => {
    const { baseUrl } = await modelServer(() => 'hang');
    const backend = createBackend({ retries: 0 });
    const controller = new AbortController();
    const pending = backend.generateObject(
      { provider: 'ollama', model: 'qwen3:8b' },
      { apiKey: null, baseUrl },
      request(controller.signal),
    );
    setTimeout(() => controller.abort(), 30);
    expect(await pending).toMatchObject({ ok: false, problem: 'aborted' });
    server?.closeAllConnections();

    const nowhere = { apiKey: null, baseUrl: 'http://127.0.0.1:9' };
    await expect(backend.listModels('ollama', nowhere)).rejects.toMatchObject({ problem: 'unreachable' });
    await expect(backend.listModels('ollama', { apiKey: null, baseUrl: null })).rejects.toMatchObject({
      problem: 'unreachable',
    });
    const dead = await backend.generateObject({ provider: 'ollama', model: 'qwen3:8b' }, nowhere, request());
    expect(dead).toMatchObject({ ok: false, problem: 'unreachable' });
  });
});
