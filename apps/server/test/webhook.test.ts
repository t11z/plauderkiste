import type { ParentOverview, Scene, WebhookState } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { type Db, migrate, openDb } from '../src/db.ts';
import * as memories from '../src/memory-store.ts';
import * as rooms from '../src/room-store.ts';
import { memoryVault } from '../src/vault.ts';
import {
  createWebhook,
  parseWebhookUrl,
  WEBHOOK_PAUSE,
  WEBHOOK_RETRIES,
  WebhookAddressError,
  webhookMessage,
} from '../src/webhook.ts';
import { answer, type Harness, harness, listener, MINUTE, manualClock } from './helpers.ts';

const ADDRESS = 'https://notify.example.org/kitchen-9f3a?token=quiet';
const TARGET = 'https://notify.example.org';
const GERMAN = 'Plauderkiste: Im Elternbereich wartet ein neuer Hinweis.';
const DAY = 24 * 60 * MINUTE;

/** Stands in for the network: records every call and answers with the statuses lined up, then with 200. */
function network(...statuses: Array<number | 'down'>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const send = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const status = statuses.shift() ?? 200;
    if (status === 'down') throw new TypeError('fetch failed');
    return new Response(status === 204 || status === 302 ? null : 'ok', { status });
  }) as typeof fetch;
  return { calls, send };
}

function standalone(...statuses: Array<number | 'down'>) {
  const db: Db = openDb(':memory:');
  migrate(db);
  const clock = manualClock();
  const net = network(...statuses);
  const vault = memoryVault();
  const webhook = createWebhook({ db, vault, now: () => clock.now, timers: clock.timers, fetch: net.send });
  return { db, clock, net, vault, webhook };
}

describe('the address of the webhook', () => {
  it('is an http or https address without a name and a password', () => {
    expect(parseWebhookUrl(ADDRESS).href).toBe(ADDRESS);
    expect(parseWebhookUrl('http://192.168.1.20:8080/topic').host).toBe('192.168.1.20:8080');
    for (const text of [
      'notify.example.org/topic',
      'ftp://notify.example.org/topic',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'https://parent:secret@notify.example.org/topic',
      'https://parent@notify.example.org/topic',
    ]) {
      expect(() => parseWebhookUrl(text), text).toThrow(WebhookAddressError);
    }
  });

  it('is kept sealed, and only scheme and host are shown again', () => {
    const { db, webhook } = standalone();
    expect(webhook.state()).toEqual({ target: null, last: null });
    webhook.set(ADDRESS, 'de');
    expect(webhook.state()).toEqual({ target: TARGET, last: null });
    const kept = JSON.stringify(db.prepare('SELECT key, value FROM settings').all());
    expect(kept).toContain(TARGET);
    expect(kept).not.toContain('kitchen-9f3a');
    expect(kept).not.toContain('quiet');
  });

  it('cannot be called once the instance key is another one, and says so as a failed call', async () => {
    const { db, clock, net, webhook } = standalone();
    webhook.set(ADDRESS, 'de');
    const other = createWebhook({
      db,
      vault: memoryVault(),
      now: () => clock.now,
      timers: clock.timers,
      fetch: net.send,
    });
    expect(await other.test()).toEqual({ at: clock.now, ok: false, status: null });
    expect(net.calls).toHaveLength(0);
  });
});

describe('a call of the webhook', () => {
  it('posts one fixed sentence in the language of the parent who set it, and nothing about the child', async () => {
    const { clock, net, webhook } = standalone();
    webhook.set(ADDRESS, 'de');
    webhook.flagged();
    await clock.advance(0);

    expect(net.calls).toHaveLength(1);
    const init = net.calls[0]?.init ?? {};
    expect(net.calls[0]?.url).toBe(ADDRESS);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain; charset=utf-8' });
    expect(init.body).toBe(GERMAN);
    // A redirect could lead anywhere: it is not followed.
    expect(init.redirect).toBe('manual');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(webhook.state().last).toEqual({ at: clock.now, ok: true, status: 200 });
  });

  it('speaks the language it is set to', () => {
    expect(webhookMessage('de')).toBe(GERMAN);
    expect(webhookMessage('en')).toBe('Plauderkiste: a new note is waiting in the parent area.');
    expect(webhookMessage('tr')).toBe('Plauderkiste: ebeveyn alanında yeni bir not bekliyor.');
  });

  it('counts as failed when the address answers with a redirect or an error, or not at all', async () => {
    for (const status of [302, 404, 500, 'down'] as const) {
      const { clock, webhook } = standalone(status);
      webhook.set(ADDRESS, 'en');
      expect(await webhook.test()).toEqual({ at: clock.now, ok: false, status: status === 'down' ? null : status });
    }
    const { clock, webhook } = standalone(204);
    webhook.set(ADDRESS, 'en');
    expect(await webhook.test()).toEqual({ at: clock.now, ok: true, status: 204 });
  });

  it('is tried again after ten seconds and after a minute, and then given up', async () => {
    const { clock, net, webhook } = standalone(500, 'down', 503);
    webhook.set(ADDRESS, 'en');
    webhook.flagged();
    await clock.advance(WEBHOOK_RETRIES[0] - 1);
    expect(net.calls).toHaveLength(1);
    await clock.advance(1);
    expect(net.calls).toHaveLength(2);
    await clock.advance(WEBHOOK_RETRIES[1]);
    expect(net.calls).toHaveLength(3);
    expect(webhook.state().last).toMatchObject({ ok: false, status: 503 });
    await clock.advance(DAY);
    expect(net.calls).toHaveLength(3);
    expect(clock.pending()).toBe(0);
  });

  it('is not repeated once it went through', async () => {
    const { clock, net, webhook } = standalone(500);
    webhook.set(ADDRESS, 'en');
    webhook.flagged();
    await clock.advance(WEBHOOK_RETRIES[0]);
    expect(net.calls).toHaveLength(2);
    expect(webhook.state().last).toMatchObject({ ok: true, status: 200 });
    await clock.advance(DAY);
    expect(net.calls).toHaveLength(2);
  });

  it('happens at most once in five minutes, and one call follows for what came in between', async () => {
    const { clock, net, webhook } = standalone();
    webhook.set(ADDRESS, 'en');
    webhook.flagged();
    await clock.advance(MINUTE);
    webhook.flagged();
    await clock.advance(MINUTE);
    webhook.flagged();
    await clock.advance(WEBHOOK_PAUSE - 2 * MINUTE - 1);
    expect(net.calls).toHaveLength(1);
    await clock.advance(1);
    expect(net.calls).toHaveLength(2);
    // After a quiet time the next note is reported at once.
    await clock.advance(WEBHOOK_PAUSE);
    webhook.flagged();
    await clock.advance(0);
    expect(net.calls).toHaveLength(3);
  });

  it('is not made without an address, and no longer once the address is removed', async () => {
    const { db, clock, net, webhook } = standalone(500);
    webhook.flagged();
    await clock.advance(DAY);
    expect(await webhook.test()).toBeNull();
    expect(net.calls).toHaveLength(0);

    webhook.set(ADDRESS, 'en');
    webhook.flagged();
    await clock.advance(0);
    expect(net.calls).toHaveLength(1);
    // The retry is waiting when the parents take the address away.
    webhook.clear();
    await clock.advance(DAY);
    expect(net.calls).toHaveLength(1);
    expect(webhook.state()).toEqual({ target: null, last: null });
    expect(db.prepare("SELECT key FROM settings WHERE key LIKE 'webhook%'").all()).toEqual([]);
  });

  it('forgets how the last call went when the address changes', async () => {
    const { webhook } = standalone(500);
    webhook.set(ADDRESS, 'en');
    await webhook.test();
    expect(webhook.state().last).toMatchObject({ ok: false });
    webhook.set('http://192.168.1.20:8080/topic', 'en');
    expect(webhook.state()).toEqual({ target: 'http://192.168.1.20:8080', last: null });
  });
});

/* ------------------------------------------------------------------ in the app */

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null } as const;
const serious = {
  level: 'serious',
  topic: 'bullying',
  homeRelated: false,
  paraphrase: 'Das Kind wird in der Schule geschlagen.',
} as const;

function scene(bubbles: Array<[string, string]>, assessment: Scene['assessment'] = calm): Scene {
  return {
    bubbles: bubbles.map(([speaker, text]) => ({ speaker, text, to: 'child' })),
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment,
  };
}

describe('the webhook routes', () => {
  it('are for parents only', async () => {
    h = await harness();
    const { device } = h.addChild();
    for (const cookie of [undefined, device]) {
      expect(
        (await h.request('PUT', '/api/parent/webhook', { cookie, body: { url: ADDRESS, language: 'de' } })).statusCode,
      ).toBe(401);
      expect((await h.request('DELETE', '/api/parent/webhook', { cookie })).statusCode).toBe(401);
      expect((await h.request('POST', '/api/parent/webhook/test', { cookie })).statusCode).toBe(401);
    }
  });

  it('set, try and remove the address, and the overview shows where it points and how the last call went', async () => {
    const net = network(200, 500);
    h = await harness({ fetch: net.send });
    const parent = h.signIn(h.parentId);
    const overview = async () =>
      (await h.request('GET', '/api/parent/overview', { cookie: parent })).json() as ParentOverview;
    expect((await overview()).webhook).toEqual({ target: null, last: null });
    expect((await h.request('POST', '/api/parent/webhook/test', { cookie: parent })).statusCode).toBe(409);

    const set = await h.request('PUT', '/api/parent/webhook', {
      cookie: parent,
      body: { url: `  ${ADDRESS} `, language: 'de' },
    });
    expect(set.statusCode).toBe(200);
    expect(set.json()).toEqual({ target: TARGET, last: null });
    expect(set.body).not.toContain('kitchen-9f3a');

    const tried = await h.request('POST', '/api/parent/webhook/test', { cookie: parent });
    expect(tried.json() as WebhookState).toEqual({ target: TARGET, last: { at: h.clock.now, ok: true, status: 200 } });
    expect(net.calls).toMatchObject([{ url: ADDRESS, init: { body: GERMAN } }]);
    await h.request('POST', '/api/parent/webhook/test', { cookie: parent });
    expect((await overview()).webhook).toEqual({ target: TARGET, last: { at: h.clock.now, ok: false, status: 500 } });
    expect(JSON.stringify(await overview())).not.toContain('kitchen-9f3a');

    const removed = await h.request('DELETE', '/api/parent/webhook', { cookie: parent });
    expect(removed.json()).toEqual({ target: null, last: null });
    // Every parent of the household can read who set this up, and where it pointed.
    expect(memories.listParentActions(h.db, 10).map((entry) => [entry.action, entry.subject])).toEqual([
      ['webhook-removed', TARGET],
      ['webhook-set', TARGET],
    ]);
    // Removing what is not there is not an action.
    await h.request('DELETE', '/api/parent/webhook', { cookie: parent });
    expect(memories.listParentActions(h.db, 10)).toHaveLength(2);
  });

  it('turn away what is no address to call', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    for (const body of [
      {},
      { url: ADDRESS },
      { url: ADDRESS, language: 'xx' },
      { url: '', language: 'de' },
      { url: 'notify.example.org/topic', language: 'de' },
      { url: 'ftp://notify.example.org/topic', language: 'de' },
      { url: 'https://parent:secret@notify.example.org/topic', language: 'de' },
    ]) {
      const response = await h.request('PUT', '/api/parent/webhook', { cookie: parent, body });
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect(rooms.getSetting(h.db, 'webhook')).toBeNull();
  });
});

describe('a note about a worry', () => {
  /** A room of a child that has been here before, with the greeting shown, and an address set by a parent. */
  async function visiting() {
    const net = network();
    h = await harness({ fetch: net.send });
    const parent = h.signIn(h.parentId);
    await h.request('PUT', '/api/parent/webhook', { cookie: parent, body: { url: ADDRESS, language: 'de' } });
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    h.llm.next(answer.ok(scene([['bolle', 'Hallo Kim!']])));
    const room = h.app.rooms.enter(child);
    const device = listener();
    room.attach(device.subscriber);
    await h.clock.advance(20_000);
    const talk = async (text: string, assessment: Scene['assessment']) => {
      h.llm.next(answer.ok(scene([['bolle', 'Ich höre dir zu.']], assessment)));
      room.message(text, null);
      await h.clock.advance(15_000);
    };
    return { net, child, talk };
  }

  it('calls the address when it is serious, with nothing of what was said', async () => {
    const { net, child, talk } = await visiting();
    await talk('Die Großen hauen mich in der Schule', serious);
    expect(memories.listFlags(h.db, child.id)).toMatchObject([{ level: 'serious' }]);
    expect(net.calls).toHaveLength(1);
    expect(net.calls[0]).toMatchObject({ url: ADDRESS, init: { method: 'POST', body: GERMAN } });
    const sent = JSON.stringify(net.calls[0]);
    for (const word of ['Kim', 'hauen', 'Schule', 'geschlagen', 'bullying']) expect(sent).not.toContain(word);
  });

  it('calls nobody when it is mild', async () => {
    const { net, child, talk } = await visiting();
    await talk('Ich habe mich mit Mia gestritten', {
      level: 'mild',
      topic: 'friends',
      homeRelated: false,
      paraphrase: null,
    });
    expect(memories.listFlags(h.db, child.id)).toMatchObject([{ level: 'mild' }]);
    await h.clock.advance(WEBHOOK_PAUSE);
    expect(net.calls).toHaveLength(0);
  });

  it('is reported once for several serious messages in a row, and once more when the five minutes are over', async () => {
    const { net, child, talk } = await visiting();
    await talk('Die Großen hauen mich in der Schule', serious);
    await talk('Jeden Tag in der Pause', serious);
    await talk('Ich will da nicht mehr hin', serious);
    expect(memories.listFlags(h.db, child.id)).toHaveLength(3);
    expect(net.calls).toHaveLength(1);
    await h.clock.advance(WEBHOOK_PAUSE);
    expect(net.calls).toHaveLength(2);
    await h.clock.advance(DAY);
    expect(net.calls).toHaveLength(2);
  });
});
