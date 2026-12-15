import type { LlmSettings, ProviderId } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { LlmFailure } from '../src/llm/types.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, listener } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const KEY = 'sk-test-0123456789abcdef';
const HAIKU = { provider: 'anthropic', model: 'claude-haiku-5-5' } as const;
const SCENE = {
  bubbles: [{ speaker: 'bolle', text: 'Hallo Kim!', to: 'child' }],
  reactions: [],
  quest: { state: 'none', contributionCounts: false },
  assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
};

const provider = (settings: LlmSettings, id: ProviderId) => settings.providers.find((entry) => entry.id === id);

describe('model settings', () => {
  it('belong to the parent area', async () => {
    h = await harness();
    const { device } = h.addChild();
    const routes: Array<['GET' | 'PUT' | 'DELETE', string, unknown?]> = [
      ['GET', '/api/parent/llm'],
      ['PUT', '/api/parent/llm/keys/anthropic', { key: KEY }],
      ['DELETE', '/api/parent/llm/keys/anthropic'],
      ['PUT', '/api/parent/llm/ollama', { baseUrl: 'http://ollama:11434' }],
      ['DELETE', '/api/parent/llm/ollama'],
      ['GET', '/api/parent/llm/models/fake'],
      ['PUT', '/api/parent/llm/selection', { provider: 'fake', model: 'prepared-scenes' }],
      ['DELETE', '/api/parent/llm/selection'],
      ['DELETE', '/api/parent/notices/provider-failing'],
    ];
    for (const [method, url, body] of routes) {
      expect((await h.request(method, url, { body })).statusCode, `${method} ${url}`).toBe(401);
      expect((await h.request(method, url, { body, cookie: device })).statusCode, `${method} ${url}`).toBe(401);
    }
    expect(h.llm.calls).toHaveLength(0);
  });

  it('start in demo mode with every provider listed', async () => {
    h = await harness();
    const settings: LlmSettings = (await h.request('GET', '/api/parent/llm', { cookie: h.signIn(h.parentId) })).json();
    expect(settings.selection).toBeNull();
    expect(settings.providers.map((entry) => [entry.id, entry.ready, entry.needsKey])).toEqual([
      ['anthropic', false, true],
      ['openai', false, true],
      ['google', false, true],
      ['ollama', false, false],
      ['fake', true, false],
    ]);
    expect(provider(settings, 'google')?.termsUrl).toBe('https://ai.google.dev/gemini-api/terms');
  });

  it('take a key once and never give it back', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const stored = await h.request('PUT', '/api/parent/llm/keys/anthropic', {
      cookie: parent,
      body: { key: ` ${KEY} ` },
    });
    expect(provider(stored.json(), 'anthropic')).toMatchObject({ ready: true, keySource: 'stored' });
    expect(stored.body).not.toContain(KEY);
    expect((await h.request('GET', '/api/parent/llm', { cookie: parent })).body).not.toContain(KEY);
    expect((await h.request('GET', '/api/parent/overview', { cookie: parent })).body).not.toContain(KEY);
    const row = h.db.prepare('SELECT sealed FROM provider_keys WHERE provider = ?').get('anthropic') as {
      sealed: Uint8Array;
    };
    expect(Buffer.from(row.sealed).includes(KEY)).toBe(false);

    h.llm.next(answer.ok(SCENE));
    await h.request('PUT', '/api/parent/llm/selection', { cookie: parent, body: HAIKU });
    expect(h.llm.calls[0]?.access.apiKey).toBe(KEY);

    const removed = await h.request('DELETE', '/api/parent/llm/keys/anthropic', { cookie: parent });
    expect(provider(removed.json(), 'anthropic')).toMatchObject({ ready: false, keySource: null });

    const put = (url: string, body: unknown) => h.request('PUT', url, { cookie: parent, body });
    expect((await put('/api/parent/llm/keys/anthropic', { key: 'short' })).statusCode).toBe(400);
    expect((await put('/api/parent/llm/keys/ollama', { key: KEY })).statusCode).toBe(400);
    expect((await put('/api/parent/llm/keys/fake', { key: KEY })).statusCode).toBe(400);
    expect((await put('/api/parent/llm/keys/mystery', { key: KEY })).statusCode).toBe(404);
  });

  it('report a key from the environment and prefer it', async () => {
    h = await harness({ env: { ANTHROPIC_API_KEY: 'sk-from-the-environment' } });
    const parent = h.signIn(h.parentId);
    const settings = await h.request('PUT', '/api/parent/llm/keys/anthropic', { cookie: parent, body: { key: KEY } });
    expect(provider(settings.json(), 'anthropic')).toMatchObject({ ready: true, keySource: 'environment' });
    expect(settings.body).not.toContain('sk-from-the-environment');
    h.llm.next(answer.ok(SCENE));
    await h.request('PUT', '/api/parent/llm/selection', { cookie: parent, body: HAIKU });
    expect(h.llm.calls[0]?.access.apiKey).toBe('sk-from-the-environment');
  });

  it('take the address of a local model server only as a plain web address', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const set = (baseUrl: string) => h.request('PUT', '/api/parent/llm/ollama', { cookie: parent, body: { baseUrl } });
    expect(provider((await set('http://ollama:11434/')).json(), 'ollama')).toMatchObject({
      ready: true,
      baseUrl: 'http://ollama:11434',
    });
    expect((await set('file:///etc/passwd')).statusCode).toBe(400);
    expect((await set('http://user:secret@ollama:11434')).statusCode).toBe(400);
    expect((await set('')).statusCode).toBe(400);
    const cleared = await h.request('DELETE', '/api/parent/llm/ollama', { cookie: parent });
    expect(provider(cleared.json(), 'ollama')?.ready).toBe(false);
  });
});

describe('model list', () => {
  it('shows what the provider offers now, the small class first', async () => {
    h = await harness({ env: { ANTHROPIC_API_KEY: KEY } });
    const parent = h.signIn(h.parentId);
    h.llm.models.set('anthropic', [
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', created: 3 },
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', created: 2 },
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', created: 1 },
    ]);
    const listed = await h.request('GET', '/api/parent/llm/models/anthropic', { cookie: parent });
    expect(listed.json()).toEqual([
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', recommended: true },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', recommended: false },
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', recommended: false },
    ]);
    expect((await h.request('GET', '/api/parent/llm/models/fake', { cookie: parent })).json()).toHaveLength(1);
    expect((await h.request('GET', '/api/parent/llm/models/mystery', { cookie: parent })).statusCode).toBe(404);
  });

  it('says why a list could not be fetched, without passing on what the provider wrote', async () => {
    h = await harness({ env: { ANTHROPIC_API_KEY: KEY, OPENAI_API_KEY: KEY, OLLAMA_BASE_URL: 'http://ollama:11434' } });
    const parent = h.signIn(h.parentId);
    const fetchList = (id: string) => h.request('GET', `/api/parent/llm/models/${id}`, { cookie: parent });

    expect((await fetchList('google')).json()).toMatchObject({ error: 'provider_credentials' });
    h.llm.models.set('anthropic', new LlmFailure('credentials', `The key ${KEY} is not valid.`));
    const rejected = await fetchList('anthropic');
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json().error).toBe('provider_credentials');
    expect(rejected.body).not.toContain(KEY);

    h.llm.models.set('ollama', new LlmFailure('unreachable'));
    expect(await fetchList('ollama')).toMatchObject({ statusCode: 502 });
    expect((await fetchList('ollama')).json().error).toBe('provider_unreachable');
    h.llm.models.set('openai', new Error('unexpected'));
    expect((await fetchList('openai')).json().error).toBe('provider_error');
  });
});

describe('model choice', () => {
  it('is saved and tried out with one call that counts as a test', async () => {
    h = await harness({ env: { ANTHROPIC_API_KEY: KEY } });
    const parent = h.signIn(h.parentId);
    h.llm.next(answer.ok(SCENE));
    const tested = await h.request('PUT', '/api/parent/llm/selection', { cookie: parent, body: HAIKU });
    expect(tested.json()).toEqual({ ok: true, ms: 5, problem: 'none' });
    expect(h.llm.calls).toHaveLength(1);
    expect(h.llm.calls[0]?.choice).toEqual(HAIKU);
    expect((await h.request('GET', '/api/parent/llm', { cookie: parent })).json().selection).toEqual(HAIKU);
    expect(h.db.prepare('SELECT child_id, task, provider, model, calls FROM usage').all()).toEqual([
      { child_id: '', task: 'test', provider: 'anthropic', model: 'claude-haiku-5-5', calls: 1 },
    ]);
    // The test conversation is not a conversation of any child.
    expect(h.db.prepare('SELECT count(*) AS rows FROM messages').get()).toEqual({ rows: 0 });

    const { child } = h.addChild();
    h.app.rooms.enter(child).attach(listener().subscriber);
    await h.clock.advance(1000);
    expect(h.llm.calls[1]?.choice).toEqual(HAIKU);
  });

  it('stays even when the test fails, and the answer says what went wrong', async () => {
    h = await harness({ env: { ANTHROPIC_API_KEY: KEY } });
    const parent = h.signIn(h.parentId);
    const choose = () => h.request('PUT', '/api/parent/llm/selection', { cookie: parent, body: HAIKU });

    h.llm.next(answer.fail('credentials'));
    expect((await choose()).json()).toEqual({ ok: false, ms: 5, problem: 'credentials' });
    h.llm.next(answer.fail('unreachable'));
    expect((await choose()).json()).toMatchObject({ ok: false, problem: 'unreachable' });
    h.llm.next(answer.fail('format'), answer.ok({ ...SCENE, bubbles: [] }));
    expect((await choose()).json()).toMatchObject({ ok: false, problem: 'format' });
    h.llm.next(answer.fail('format'), answer.ok(SCENE));
    expect((await choose()).json()).toMatchObject({ ok: true, problem: 'none' });

    expect((await h.request('GET', '/api/parent/llm', { cookie: parent })).json().selection).toEqual(HAIKU);
    // A failed test in the parent area is not a failing provider in the room.
    expect(rooms.listNotices(h.db)).toEqual([]);
  });

  it('needs a provider that is set up and can be taken back', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const choose = (body: unknown) => h.request('PUT', '/api/parent/llm/selection', { cookie: parent, body });
    expect((await choose(HAIKU)).json()).toMatchObject({ error: 'provider_not_ready' });
    expect((await choose({ provider: 'ollama', model: 'qwen3:8b' })).statusCode).toBe(409);
    expect((await choose({ provider: 'mystery', model: 'x' })).statusCode).toBe(400);
    expect((await choose({ provider: 'anthropic', model: '' })).statusCode).toBe(400);
    expect(h.llm.calls).toHaveLength(0);

    expect((await choose({ provider: 'fake', model: 'prepared-scenes' })).json()).toMatchObject({ ok: true });
    const cleared = await h.request('DELETE', '/api/parent/llm/selection', { cookie: parent });
    expect(cleared.json().selection).toBeNull();
  });
});

describe('notices', () => {
  it('tell parents that the provider keeps failing, without any content, until they dismiss it', async () => {
    h = await harness({ env: { ANTHROPIC_API_KEY: KEY } });
    const parent = h.signIn(h.parentId);
    h.llm.next(answer.ok(SCENE));
    await h.request('PUT', '/api/parent/llm/selection', { cookie: parent, body: HAIKU });

    const { child } = h.addChild();
    const room = h.app.rooms.enter(child);
    room.attach(listener().subscriber);
    await h.clock.advance(60_000);
    for (const text of ['Eins', 'Zwei', 'Drei']) {
      h.llm.next(answer.fail('unreachable'));
      room.message(text, null);
      await h.clock.advance(20_000);
    }
    const overview = (await h.request('GET', '/api/parent/overview', { cookie: parent })).json();
    expect(overview.notices).toEqual([{ kind: 'provider-failing', at: expect.any(Number), detail: 'unreachable' }]);

    expect((await h.request('DELETE', '/api/parent/notices/provider-failing', { cookie: parent })).json()).toEqual({
      ok: true,
    });
    expect((await h.request('GET', '/api/parent/overview', { cookie: parent })).json().notices).toEqual([]);
  });
});
