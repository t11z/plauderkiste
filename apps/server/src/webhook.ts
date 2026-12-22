import type { Language, WebhookState } from '@plauderkiste/shared';
import type { Db } from './db.ts';
import type { Timers } from './engine/room.ts';
import * as rooms from './room-store.ts';
import type { Vault } from './vault.ts';

/**
 * The parents' webhook of specification section 11.4: when a serious note about a child is stored,
 * the server calls an address the parents set, for example a topic of a notification service they
 * host themselves. The call says that a note is waiting, and nothing else: no name, no topic, no
 * word of the conversation. It is the only thing besides the prompts that leaves the instance.
 */

/** What the call says, in the language of the parent who set the address. English where there is no text yet. */
const MESSAGES: Partial<Record<Language, string>> & { en: string } = {
  en: 'Plauderkiste: a new note is waiting in the parent area.',
  de: 'Plauderkiste: Im Elternbereich wartet ein neuer Hinweis.',
};
export const webhookMessage = (language: Language): string => MESSAGES[language] ?? MESSAGES.en;

/** How long a call may take. */
export const WEBHOOK_TIMEOUT = 5_000;
/**
 * At most one call in this time. A second serious note within it is not lost: one call follows
 * when the time is over. The message would say the same thing twice anyway.
 */
export const WEBHOOK_PAUSE = 5 * 60_000;
/** A call that fails is tried again after these waits, then given up. */
export const WEBHOOK_RETRIES = [10_000, 60_000] as const;

const SETTING = 'webhook';
const LAST = 'webhook.last';
const SEAL = 'webhook-url';

/** sealed: the address, encrypted with the instance key like a provider key, as base64. */
type Stored = { sealed: string; target: string; language: Language };

export class WebhookAddressError extends Error {}

/** Only http and https, and no name and password in the address: a secret belongs in the path or the query. */
export function parseWebhookUrl(text: string): URL {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new WebhookAddressError('This is not an address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new WebhookAddressError('The address must begin with http:// or https://.');
  }
  if (url.username || url.password) {
    throw new WebhookAddressError('The address must not contain a user name or a password.');
  }
  return url;
}

export type WebhookDeps = {
  db: Db;
  vault: Vault;
  now: () => number;
  timers: Timers;
  /** Injected by tests. */
  fetch?: typeof fetch;
};

export type Webhook = ReturnType<typeof createWebhook>;

export function createWebhook(deps: WebhookDeps) {
  const { db, vault, now, timers } = deps;
  const send = deps.fetch ?? fetch;
  /** The one call that is scheduled: a retry, or the call that follows a pause. */
  let waiting: unknown = null;
  let lastCallAt = Number.NEGATIVE_INFINITY;

  const stored = () => rooms.getSetting<Stored>(db, SETTING);

  function schedule(callback: () => void, ms: number): void {
    if (waiting !== null) timers.clear(waiting);
    waiting = timers.set(() => {
      waiting = null;
      callback();
    }, ms);
  }

  /** One call. Never throws, and keeps how it went for the parent area. */
  async function call(): Promise<NonNullable<WebhookState['last']>> {
    const setting = stored();
    // null: the instance key is no longer the one the address was sealed with. It has to be entered again.
    const address = setting ? vault.open(SEAL, Buffer.from(setting.sealed, 'base64')) : null;
    let status: number | null = null;
    if (setting && address !== null) {
      try {
        const response = await send(address, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          body: webhookMessage(setting.language),
          // A redirect could lead anywhere. The address the parents set is the one that is called.
          redirect: 'manual',
          signal: AbortSignal.timeout(WEBHOOK_TIMEOUT),
        });
        status = response.status;
        // The answer is of no interest, and nothing of it is kept.
        await response.body?.cancel().catch(() => undefined);
      } catch {
        status = null;
      }
    }
    const last = { at: now(), ok: status !== null && status >= 200 && status < 300, status };
    // The address may have been removed while the call was under way.
    if (stored()) rooms.setSetting(db, LAST, last);
    return last;
  }

  function attempt(retry: number): void {
    lastCallAt = now();
    void call().then((last) => {
      const wait = WEBHOOK_RETRIES[retry];
      if (!last.ok && wait !== undefined && stored() && waiting === null) schedule(() => attempt(retry + 1), wait);
    });
  }

  return {
    state(): WebhookState {
      const setting = stored();
      return { target: setting?.target ?? null, last: setting ? rooms.getSetting(db, LAST) : null };
    },

    /** Sets the address. Throws WebhookAddressError for one that cannot be called. */
    set(text: string, language: Language): void {
      const url = parseWebhookUrl(text);
      const value: Stored = {
        sealed: Buffer.from(vault.seal(SEAL, url.href)).toString('base64'),
        target: `${url.protocol}//${url.host}`,
        language,
      };
      rooms.setSetting(db, SETTING, value);
      rooms.deleteSetting(db, LAST);
    },

    clear(): void {
      if (waiting !== null) timers.clear(waiting);
      waiting = null;
      rooms.deleteSetting(db, SETTING);
      rooms.deleteSetting(db, LAST);
    },

    /** One call now, for the button in the parent area. null: no address is set. */
    async test(): Promise<WebhookState['last']> {
      return stored() ? call() : null;
    },

    /** A serious note was stored, or a milder one became serious. */
    flagged(): void {
      if (!stored() || waiting !== null) return;
      const since = now() - lastCallAt;
      if (since >= WEBHOOK_PAUSE) attempt(0);
      else schedule(() => attempt(0), WEBHOOK_PAUSE - since);
    },

    /** At shutdown: nothing is called any more. */
    stop(): void {
      if (waiting !== null) timers.clear(waiting);
      waiting = null;
    },
  };
}
