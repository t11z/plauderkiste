import { resolve } from 'node:path';
import type { ChildInput, KeySum, ModelChoice, ProviderId, RoomEvent, TypingSums } from '@plauderkiste/shared';
import type { InjectOptions, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.ts';
import type { Config } from '../src/config.ts';
import { type Content, loadContent } from '../src/content.ts';
import { migrate, openDb } from '../src/db.ts';
import type { Subscriber, Timers } from '../src/engine/room.ts';
import { createBackend } from '../src/llm/backend.ts';
import type { Access, LlmBackend, ObjectRequest, ObjectResult, RawModel } from '../src/llm/types.ts';
import * as store from '../src/store.ts';
import { memoryVault } from '../src/vault.ts';

export const ORIGIN = 'http://localhost:8080';
export const CONTENT_DIR = resolve(import.meta.dirname, '../../../content');
export const MINUTE = 60_000;

/** The characters that ship, in the order of the picture board, without the ones named. */
export function shipped(...without: string[]): string[] {
  return [...loadContent(CONTENT_DIR).personas.keys()].filter((id) => !without.includes(id));
}

/** The shipped content with only the named quests, so that a test knows which one is drawn. */
export function onlyQuests(...ids: string[]): Content {
  const content = loadContent(CONTENT_DIR);
  const quests = new Map(
    ids.map((id) => {
      const quest = content.quests.get(id);
      if (!quest) throw new Error(`There is no quest "${id}".`);
      return [id, quest] as const;
    }),
  );
  return { ...content, quests };
}

/** Lets pending promises settle, including those of a model call that answers at once. */
export const settle = () => new Promise<void>((done) => setImmediate(done));

/**
 * A clock the test moves by hand. `now` can be set directly; advance() also runs every timer
 * that falls due on the way, in order, and lets promises settle in between.
 */
export function manualClock(start = Date.UTC(2026, 0, 5, 12)) {
  let sequence = 0;
  const pending = new Map<number, { due: number; callback: () => void }>();
  const timers: Timers = {
    set(callback, ms) {
      sequence += 1;
      pending.set(sequence, { due: clock.now + ms, callback });
      return sequence;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
  };
  const clock = {
    now: start,
    timers,
    pending: () => pending.size,
    async advance(ms: number): Promise<void> {
      const target = clock.now + ms;
      for (;;) {
        await settle();
        const next = [...pending.entries()]
          .filter(([, timer]) => timer.due <= target)
          .sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
        if (!next) break;
        pending.delete(next[0]);
        clock.now = Math.max(clock.now, next[1].due);
        next[1].callback();
      }
      clock.now = target;
      await settle();
    },
  };
  return clock;
}

export type ManualClock = ReturnType<typeof manualClock>;

type Responder = (request: ObjectRequest<unknown>) => ObjectResult<unknown> | Promise<ObjectResult<unknown>>;

const NO_USAGE = { inputTokens: 100, cachedInputTokens: 0, outputTokens: 20, estimated: false };

/** Shorthand for what a model call returns in a scripted test. */
export const answer = {
  ok: (object: unknown): ObjectResult<unknown> => ({ ok: true, object, usage: NO_USAGE, ms: 5 }),
  fail: (problem: 'format' | 'credentials' | 'unreachable' | 'other'): ObjectResult<unknown> => ({
    ok: false,
    problem,
    usage: { ...NO_USAGE, outputTokens: 0 },
    ms: 5,
  }),
  /** Stays open until the caller aborts, like a model that is still thinking. */
  hang: (): Responder => (request) =>
    new Promise((done) => {
      const aborted = () =>
        done({ ok: false, problem: 'aborted', usage: { ...NO_USAGE, outputTokens: 0, estimated: true }, ms: 5 });
      if (request.signal?.aborted) aborted();
      else request.signal?.addEventListener('abort', aborted, { once: true });
    }),
};

/**
 * A backend whose answers the test lines up beforehand. Without a prepared answer it behaves like
 * the built-in fake provider, whatever provider is selected, and answers without delay.
 */
export function scriptedBackend() {
  const fake = createBackend({ fakeDelayMs: 0 });
  const queue: Array<Responder | ObjectResult<unknown>> = [];
  const calls: Array<{ choice: ModelChoice; access: Access; request: ObjectRequest<unknown> }> = [];
  const models = new Map<ProviderId, RawModel[] | Error>();
  const backend: LlmBackend = {
    async generateObject<T>(choice: ModelChoice, access: Access, request: ObjectRequest<T>) {
      calls.push({ choice, access, request: request as ObjectRequest<unknown> });
      const next = queue.shift();
      if (next === undefined)
        return fake.generateObject({ provider: 'fake', model: 'prepared-scenes' }, access, request);
      const result = typeof next === 'function' ? await next(request as ObjectRequest<unknown>) : next;
      return result as ObjectResult<T>;
    },
    async listModels(provider, access) {
      const listed = models.get(provider);
      if (listed instanceof Error) throw listed;
      return listed ?? fake.listModels(provider, access);
    },
  };
  return {
    backend,
    calls,
    models,
    /** Lines up the answers to the next model calls, in order. */
    next(...answers: Array<Responder | ObjectResult<unknown>>) {
      queue.push(...answers);
    },
    waiting: () => queue.length,
  };
}

type RequestOptions = { cookie?: string; body?: unknown; origin?: string | null };

/** An app on an in-memory database with a clock the test moves by hand and a model that answers as scripted. */
export async function harness(
  options: {
    config?: Partial<Config>;
    parent?: boolean;
    env?: Record<string, string | undefined>;
    /** The catalogue of the app, for a test that wants only some of it. */
    content?: Content;
    /** When the clock starts. */
    start?: number;
    /** What stands in for the network when the parents' webhook is called. */
    fetch?: typeof fetch;
  } = {},
) {
  const db = openDb(':memory:');
  migrate(db);
  const clock = manualClock(options.start);
  const llm = scriptedBackend();
  const config: Config = {
    origin: ORIGIN,
    rpId: 'localhost',
    port: 8080,
    host: '127.0.0.1',
    dataDir: '/nonexistent',
    trustProxy: false,
    secureCookies: false,
    webRoot: null,
    contentDir: CONTENT_DIR,
    rateLimit: false,
    ...options.config,
  };
  const app = await buildApp({
    config,
    db,
    now: () => clock.now,
    timers: clock.timers,
    content: options.content ?? loadContent(CONTENT_DIR),
    vault: memoryVault(),
    backend: llm.backend,
    env: options.env ?? {},
    random: () => 0,
    fetch: options.fetch,
  });
  const parentCookie = `${config.secureCookies ? '__Host-' : ''}plauderkiste_parent`;
  const deviceCookie = `${config.secureCookies ? '__Host-' : ''}plauderkiste_device`;

  const addParent = (displayName: string, credentialId: string): string => {
    // The server hands this id to the browser as base64url, so it has to be valid base64url like the real ones.
    const webauthnUserId = Buffer.from(`user-${credentialId}`).toString('base64url');
    const id = store.createParent(db, { displayName, webauthnUserId }, clock.now);
    store.addPasskey(
      db,
      { id: credentialId, parentId: id, publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ['internal'] },
      clock.now,
    );
    return id;
  };
  /** Stands in for a passkey ceremony, which needs a browser; the end-to-end tests cover the real one. */
  const signIn = (parentId: string): string => `${parentCookie}=${store.createParentSession(db, parentId, clock.now)}`;

  const parentId = options.parent === false ? '' : addParent('Alex', 'cred-alex');

  const request = (
    method: InjectOptions['method'],
    url: string,
    { cookie, body, origin = config.origin }: RequestOptions = {},
  ) => {
    const headers: Record<string, string> = {};
    if (origin !== null) headers.origin = origin;
    if (cookie) headers.cookie = cookie;
    return app.inject({ method, url, headers, ...(body === undefined ? {} : { payload: body as object }) });
  };

  /** A child profile and a device that is paired for it, without going through the parent area. */
  const addChild = (input: Partial<ChildInput> = {}) => {
    const child = store.createChild(db, { ...kim, ...input }, clock.now);
    const device = `${deviceCookie}=${store.createDeviceSession(db, { label: 'Laptop', childIds: [child.id] }, clock.now)}`;
    return { child, device };
  };

  return { app, db, clock, llm, config, parentId, addParent, signIn, request, addChild };
}

export type Harness = Awaited<ReturnType<typeof harness>>;

/** Stands in for a device's connection to a room and records what the room sends. */
export function listener(id = 'connection-1') {
  const events: RoomEvent[] = [];
  const state = { closed: false };
  const subscriber: Subscriber = {
    id,
    send: (event) => {
      events.push(event);
    },
    close: () => {
      state.closed = true;
    },
  };
  return {
    subscriber,
    events,
    state,
    /** The lines the room has shown so far, as "author: text". */
    lines: () =>
      events.flatMap((event) => (event.type === 'message' ? [`${event.message.author}: ${event.message.text}`] : [])),
    phases: () => events.flatMap((event) => (event.type === 'phase' ? [event.phase] : [])),
    of: <T extends RoomEvent['type']>(type: T) =>
      events.filter((event): event is Extract<RoomEvent, { type: T }> => event.type === type),
  };
}

/** The cookie a response sets, in the form a later request sends it back. */
export function cookieFrom(response: LightMyRequestResponse, kind: 'parent' | 'device'): string {
  const cookie = response.cookies.find((candidate) => candidate.name.endsWith(`plauderkiste_${kind}`));
  if (!cookie) throw new Error(`The response sets no ${kind} cookie.`);
  return `${cookie.name}=${cookie.value}`;
}

export const kim = { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'de', readingLevel: 2 } as const;

/** The sums a message would bring whose characters were all typed at the same pace, none taken back. */
export function typed(
  text: string,
  options: { msPerKey?: number; slow?: Record<string, number>; undone?: string } = {},
): TypingSums {
  const keys = new Map<string, KeySum>();
  let activeMs = 0;
  let first = true;
  for (const char of text) {
    const code = /^[a-z]$/i.test(char) ? `Key${char.toUpperCase()}` : /^\d$/.test(char) ? `Digit${char}` : 'Other';
    const id = `${code} ${char}`;
    const key = keys.get(id) ?? { code, char, count: 0, ms: 0, timed: 0, undone: 0 };
    key.count += 1;
    if (!first) {
      const ms = options.slow?.[char.toLowerCase()] ?? options.msPerKey ?? 300;
      key.ms += ms;
      key.timed += 1;
      activeMs += ms;
    }
    if (options.undone?.includes(char) && key.undone < key.count - 1) key.undone += 1;
    first = false;
    keys.set(id, key);
  }
  const all = [...keys.values()];
  return {
    strokes: all.reduce((sum, key) => sum + key.count, 0),
    deleted: all.reduce((sum, key) => sum + key.undone, 0),
    activeMs,
    soft: 0,
    keys: all,
  };
}
