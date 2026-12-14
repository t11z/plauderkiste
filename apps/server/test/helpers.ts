import type { InjectOptions, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.ts';
import type { Config } from '../src/config.ts';
import { migrate, openDb } from '../src/db.ts';
import * as store from '../src/store.ts';

export const ORIGIN = 'http://localhost:8080';
export const MINUTE = 60_000;

type RequestOptions = { cookie?: string; body?: unknown; origin?: string | null };

/** An app on an in-memory database with a clock the test moves by hand. */
export async function harness(options: { config?: Partial<Config>; parent?: boolean } = {}) {
  const db = openDb(':memory:');
  migrate(db);
  const clock = { now: Date.UTC(2026, 0, 5, 12) };
  const config: Config = {
    origin: ORIGIN,
    rpId: 'localhost',
    port: 8080,
    host: '127.0.0.1',
    dataDir: '/nonexistent',
    trustProxy: false,
    secureCookies: false,
    webRoot: null,
    rateLimit: false,
    ...options.config,
  };
  const app = await buildApp({ config, db, now: () => clock.now });
  const parentCookie = `${config.secureCookies ? '__Host-' : ''}plauderkiste_parent`;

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

  return { app, db, clock, config, parentId, addParent, signIn, request };
}

export type Harness = Awaited<ReturnType<typeof harness>>;

/** The cookie a response sets, in the form a later request sends it back. */
export function cookieFrom(response: LightMyRequestResponse, kind: 'parent' | 'device'): string {
  const cookie = response.cookies.find((candidate) => candidate.name.endsWith(`plauderkiste_${kind}`));
  if (!cookie) throw new Error(`The response sets no ${kind} cookie.`);
  return `${cookie.name}=${cookie.value}`;
}

export const kim = { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'de', readingLevel: 2 } as const;
