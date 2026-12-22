import type { AddressInfo } from 'node:net';
import type { RoomEvent } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { IDLE_AFTER } from '../src/engine/room.ts';
import * as memories from '../src/memory-store.ts';
import * as rooms from '../src/room-store.ts';
import * as typing from '../src/typing-store.ts';
import { answer, type Harness, harness, MINUTE, shipped, typed } from './helpers.ts';

let h: Harness;
const streams: Array<{ close(): void }> = [];
afterEach(async () => {
  for (const stream of streams.splice(0)) stream.close();
  await h?.app.close();
});

/** Opens the event stream of a room over a real connection and collects what arrives. */
async function openStream(childId: string, cookie: string) {
  if (!h.app.server.listening) await h.app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = h.app.server.address() as AddressInfo;
  const controller = new AbortController();
  const response = await fetch(`http://127.0.0.1:${port}/api/room/${childId}/events`, {
    headers: { cookie },
    signal: controller.signal,
  });
  const events: RoomEvent[] = [];
  const state = { ended: false, raw: '' };
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  void (async () => {
    let buffer = '';
    for (;;) {
      const chunk = await reader?.read();
      if (!chunk || chunk.done) break;
      state.raw += chunk.value;
      buffer += chunk.value;
      let cut = buffer.indexOf('\n\n');
      while (cut >= 0) {
        for (const line of buffer.slice(0, cut).split('\n')) {
          if (line.startsWith('data: ')) events.push(JSON.parse(line.slice(6)));
        }
        buffer = buffer.slice(cut + 2);
        cut = buffer.indexOf('\n\n');
      }
    }
  })()
    .catch(() => {})
    .finally(() => {
      state.ended = true;
    });

  /** Waits in real time until the connection has delivered what the server wrote. */
  const until = async (met: () => boolean) => {
    const deadline = Date.now() + 2000;
    while (!met()) {
      if (Date.now() > deadline) throw new Error(`Still waiting. Got: ${events.map((event) => event.type).join(', ')}`);
      await new Promise((done) => setTimeout(done, 5));
    }
  };
  const stream = {
    response,
    events,
    state,
    until,
    of: <T extends RoomEvent['type']>(type: T) =>
      events.filter((event): event is Extract<RoomEvent, { type: T }> => event.type === type),
    lines: () =>
      events.flatMap((event) => (event.type === 'message' ? [`${event.message.author}: ${event.message.text}`] : [])),
    close: () => controller.abort(),
  };
  streams.push(stream);
  return stream;
}

async function connected(childId: string, cookie: string) {
  const stream = await openStream(childId, cookie);
  await stream.until(() => stream.events.length > 0);
  const [ready] = stream.of('ready');
  if (!ready) throw new Error('The stream did not start with "ready".');
  return { stream, connection: ready.connection, ready };
}

const post = (childId: string, action: string, cookie: string, body: unknown) =>
  h.request('POST', `/api/room/${childId}/${action}`, { cookie, body });

describe('room access', () => {
  it('needs a paired device that has the profile unlocked', async () => {
    h = await harness();
    const kim = h.addChild();
    const sam = h.addChild({ nickname: 'Sam' });
    const parent = h.signIn(h.parentId);

    for (const path of [`/api/room/${kim.child.id}`, `/api/room/${kim.child.id}/events`]) {
      expect((await h.request('GET', path)).statusCode).toBe(401);
      expect((await h.request('GET', path, { cookie: parent })).statusCode).toBe(401);
      expect((await h.request('GET', path, { cookie: sam.device })).statusCode).toBe(404);
    }
    const body = { connection: 'guess', text: 'Hallo', to: null };
    expect((await post(kim.child.id, 'messages', '', body)).statusCode).toBe(401);
    expect((await post(kim.child.id, 'messages', sam.device, body)).statusCode).toBe(404);
    expect((await post(kim.child.id, 'messages', kim.device, body)).statusCode).toBe(409);
    expect(h.llm.calls).toHaveLength(0);
  });

  it('shows the room without starting a session', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const room = (await h.request('GET', `/api/room/${child.id}`, { cookie: device })).json();
    expect(room).toMatchObject({ child: { id: child.id, nickname: 'Kim' }, language: 'de', phase: 'waiting' });
    expect(room.cast).toContainEqual({
      id: 'knurr',
      name: "Käpt'n Knurr",
      role: 'Kater, Seefahrer',
      rig: 'knurr',
      voice: { pitch: 185, pace: 0.95, timbre: 'gruff' },
    });
    // Before the first visit there is the box room, the starter cast and no signpost.
    expect(room.place).toEqual({ id: 'box-room', name: 'Kistenzimmer', art: 'box-room', price: 0, open: true });
    expect(room.characters).toHaveLength(shipped().length);
    expect(room.board).toBeNull();
    expect(h.llm.calls).toHaveLength(0);
    expect(h.app.rooms.find(child.id)).toBeNull();

    rooms.markIntroduced(h.db, child.id, h.clock.now);
    const later = (await h.request('GET', `/api/room/${child.id}`, { cookie: device })).json();
    expect(later.board).toMatchObject({
      fresh: true,
      places: [{ id: 'box-room' }, {}, {}, {}, { open: false, price: 40 }, {}, {}, { id: 'garden' }],
    });
    // Nothing of what the director reads about a place reaches the browser.
    expect(JSON.stringify(later)).not.toContain('occasion');
    expect(JSON.stringify(later)).not.toContain('oven');
  });
});

describe('room over the wire', () => {
  it('streams the greeting, takes a message and closes at the door', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const { stream, connection, ready } = await connected(child.id, device);

    expect(stream.response.status).toBe(200);
    expect(stream.response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(stream.response.headers.get('cache-control')).toBe('no-store');
    expect(ready.snapshot).toMatchObject({ child: { id: child.id }, history: [] });
    expect(ready.snapshot.cast).toHaveLength(5);

    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 3);
    expect(stream.lines()).toEqual([
      'bolle: Hallo Kim! Ich bin Bolle. Schön, dich kennenzulernen!',
      'pixel: Und ich bin Pixel. Schön, dass du da bist.',
      'bolle: Bei großen Sorgen um dich sagen wir es deinen Eltern. Weil wir dich mögen.',
    ]);
    expect(stream.of('message')[0]?.revealMs).toBeGreaterThan(0);

    h.llm.next(
      answer.ok({
        bubbles: [{ speaker: 'flora', text: 'Ein Hund! Wie heißt er denn?', to: 'child' }],
        reactions: [{ by: 'mimi', emoji: '❤️' }],
        quest: { state: 'none', contributionCounts: false },
        assessment: { level: 'none', topic: null, homeRelated: false, paraphrase: null },
      }),
    );
    const sent = await post(child.id, 'messages', device, { connection, text: '  Ich habe einen Hund  ', to: 'flora' });
    expect(sent.statusCode).toBe(200);
    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 5);
    expect(stream.lines().slice(3)).toEqual(['child: Ich habe einen Hund', 'flora: Ein Hund! Wie heißt er denn?']);
    expect(stream.of('reaction')).toEqual([{ type: 'reaction', messageId: sent.json().id, by: 'mimi', emoji: '❤️' }]);

    const floraLine = stream.of('message')[4]?.message.id ?? '';
    expect(
      (await post(child.id, 'reactions', device, { connection, messageId: floraLine, emoji: '😂' })).json(),
    ).toEqual({ ok: true });
    expect(
      (await post(child.id, 'reactions', device, { connection, messageId: sent.json().id, emoji: '😂' })).statusCode,
    ).toBe(404);
    expect(
      (await post(child.id, 'reactions', device, { connection, messageId: floraLine, emoji: '🤖' })).statusCode,
    ).toBe(400);
    expect((await post(child.id, 'typing', device, { connection, hasText: true })).statusCode).toBe(200);
    expect((await post(child.id, 'visibility', device, { connection, visible: false })).statusCode).toBe(200);

    expect((await post(child.id, 'leave', device, { connection })).statusCode).toBe(200);
    await stream.until(() => stream.state.ended);
    expect(stream.events.at(-1)).toEqual({ type: 'closed', reason: 'left' });
    expect(h.app.rooms.find(child.id)).toBeNull();
    expect((await post(child.id, 'messages', device, { connection, text: 'Noch da?', to: null })).statusCode).toBe(409);

    const after = (await h.request('GET', `/api/room/${child.id}`, { cookie: device })).json();
    expect(after.history.map((message: { author: string }) => message.author)).toEqual([
      'bolle',
      'pixel',
      'bolle',
      'child',
      'flora',
    ]);
    expect(after.history[4].reactions).toEqual([{ by: 'child', emoji: '😂' }]);
  });

  it('hands the room to the device that opened it last', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const first = await connected(child.id, device);
    await h.clock.advance(MINUTE / 2);
    await first.stream.until(() => first.stream.lines().length === 3);

    const second = await connected(child.id, device);
    await first.stream.until(() => first.stream.state.ended);
    expect(first.stream.events.at(-1)).toEqual({ type: 'taken-over' });
    expect(second.ready.snapshot.history).toHaveLength(3);
    expect(second.connection).not.toBe(first.connection);

    const body = { text: 'Hallo', to: null };
    expect((await post(child.id, 'messages', device, { ...body, connection: first.connection })).statusCode).toBe(409);
    expect((await post(child.id, 'messages', device, { ...body, connection: second.connection })).statusCode).toBe(200);
    expect(h.llm.calls).toHaveLength(2);
  });

  it('keeps the session when the connection drops, and lets the page come back', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const first = await connected(child.id, device);
    await h.clock.advance(MINUTE / 2);
    await first.stream.until(() => first.stream.lines().length === 3);
    first.stream.close();
    await first.stream.until(() => first.stream.state.ended);
    await new Promise((done) => setTimeout(done, 20));

    // Nobody is there to see an idle scene, so none is made.
    await h.clock.advance(IDLE_AFTER * 2);
    expect(h.llm.calls).toHaveLength(1);

    const back = await connected(child.id, device);
    expect(back.ready.snapshot.history).toHaveLength(3);
    expect(rooms.countMessages(h.db, child.id)).toBe(3);
    expect(h.db.prepare('SELECT count(*) AS sessions FROM play_sessions').get()).toEqual({ sessions: 1 });
  });

  it('rejects what is not a message', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const { connection } = await connected(child.id, device);
    const send = (body: Record<string, unknown>) =>
      post(child.id, 'messages', device, { connection, to: null, ...body });
    expect((await send({ text: '' })).statusCode).toBe(400);
    expect((await send({ text: '   ' })).statusCode).toBe(400);
    expect((await send({ text: 'a'.repeat(501) })).statusCode).toBe(400);
    expect((await send({ text: 'a'.repeat(500) })).statusCode).toBe(200);
    expect((await send({ text: 'Hallo', to: 'nobody' })).statusCode).toBe(200);
    const written = rooms.history(h.db, child.id, 20).filter((message) => message.author === 'child');
    expect(written.at(-1)).toMatchObject({ text: 'Hallo', to: null });
  });

  it('throttles a device that floods the room with messages', async () => {
    h = await harness({ config: { rateLimit: true } });
    const { child, device } = h.addChild();
    const { connection } = await connected(child.id, device);
    const codes: number[] = [];
    for (let index = 0; index < 31; index += 1) {
      codes.push(
        (await post(child.id, 'messages', device, { connection, text: `Nummer ${index}`, to: null })).statusCode,
      );
    }
    expect(codes.filter((code) => code === 200)).toHaveLength(30);
    expect(codes.at(-1)).toBe(429);
  });
});

describe('what the browser measured, sent along with a message', () => {
  const text = 'Ich habe 2 Hunde, und du?';
  const weeks = (childId: string) => typing.weeksSince(h.db, childId, '2000-01-01');
  const written = (childId: string) =>
    rooms.history(h.db, childId, 20).flatMap((message) => (message.author === 'child' ? [message.text] : []));

  it('is kept as sums of the week, of each key and of the visit', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const { connection } = await connected(child.id, device);
    const sums = typed(text);
    expect((await post(child.id, 'messages', device, { connection, text, to: null, typing: sums })).statusCode).toBe(
      200,
    );
    expect(weeks(child.id)).toMatchObject([
      { strokes: sums.strokes, deleted: 0, activeMs: sums.activeMs, messages: 1 },
    ]);
    expect(typing.keysSince(h.db, child.id, '2000-01-01')).toHaveLength(sums.keys.length);
    expect(h.db.prepare('SELECT typed_strokes, typed_deleted, typed_ms FROM play_sessions').get()).toEqual({
      typed_strokes: sums.strokes,
      typed_deleted: 0,
      typed_ms: sums.activeMs,
    });
    // The rows hold numbers per key. What was written is in the conversation and nowhere in them.
    const kept = JSON.stringify([
      h.db.prepare('SELECT * FROM typing_weeks').all(),
      h.db.prepare('SELECT * FROM key_stats ORDER BY code, char').all(),
    ]);
    for (const word of ['Hunde', 'habe', 'Ich']) expect(kept).not.toContain(word);
  });

  it('never turns a message away: sums that do not add up or are no sums are dropped, and the message is taken', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const { connection } = await connected(child.id, device);
    const good = typed(text);
    const odd: unknown[] = [
      { ...good, strokes: good.strokes + 40 },
      { ...good, keys: good.keys.map((key) => ({ ...key, code: '<script>' })) },
      { ...good, keys: good.keys.map((key) => ({ ...key, char: 'Hunde' })) },
      { strokes: -1 },
      'nonsense',
      null,
    ];
    for (const [index, sums] of odd.entries()) {
      const sent = await post(child.id, 'messages', device, {
        connection,
        text: `Nummer ${index}`,
        to: null,
        typing: sums,
      });
      expect(sent.statusCode).toBe(200);
    }
    expect(written(child.id)).toEqual(odd.map((_, index) => `Nummer ${index}`));
    expect(weeks(child.id)).toEqual([]);
    expect(typing.keysSince(h.db, child.id, '2000-01-01')).toEqual([]);
  });

  it('tells the model nothing: the scene is asked for in the same words with or without it', async () => {
    const prompts: string[] = [];
    for (const sums of [undefined, typed(text, { slow: { h: 2000 }, undone: 'u' })]) {
      h = await harness();
      const { child, device } = h.addChild();
      const { stream, connection } = await connected(child.id, device);
      await h.clock.advance(MINUTE / 2);
      await stream.until(() => stream.lines().length === 3);
      const body = { connection, text, to: null, ...(sums ? { typing: sums } : {}) };
      expect((await post(child.id, 'messages', device, body)).statusCode).toBe(200);
      await h.clock.advance(MINUTE / 2);
      await stream.until(() => stream.lines().length > 4);
      const request = h.llm.calls.at(-1)?.request;
      prompts.push(`${request?.system}\n${request?.prompt}`);
      stream.close();
      await h.app.close();
    }
    expect(prompts[0]).toContain(text);
    expect(prompts[1]).toBe(prompts[0]);
  });

  it('stays when the parents reset the memory, and goes with the profile', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const { connection } = await connected(child.id, device);
    await post(child.id, 'messages', device, { connection, text, to: null, typing: typed(text) });
    const parent = h.signIn(h.parentId);
    expect(
      (await h.request('POST', `/api/parent/children/${child.id}/memory/reset`, { cookie: parent })).statusCode,
    ).toBe(200);
    expect(weeks(child.id)).toHaveLength(1);
    expect((await h.request('DELETE', `/api/parent/children/${child.id}`, { cookie: parent })).statusCode).toBe(200);
    expect(weeks(child.id)).toEqual([]);
    expect(h.db.prepare('SELECT count(*) AS rows FROM key_stats').get()).toEqual({ rows: 0 });
    expect(h.db.prepare('SELECT count(*) AS rows FROM typing_milestones').get()).toEqual({ rows: 0 });
  });
});

describe('the picture board over the wire', () => {
  /** A child on its second visit, greeted by the built-in fake. */
  async function secondVisit() {
    h = await harness();
    const { child, device } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - 24 * 60 * MINUTE);
    const room = await connected(child.id, device);
    await h.clock.advance(MINUTE / 2);
    await room.stream.until(() => room.stream.lines().length === 2);
    return { child, device, ...room };
  }

  it('greets in the place, moves the room and plays the arrival with the host first', async () => {
    const { child, device, stream, connection, ready } = await secondVisit();
    expect(ready.snapshot.board?.fresh).toBe(true);
    expect(stream.lines()).toEqual([
      'bolle: Hallo Kim! Schön, dass du wieder da bist. Wir sind hier: Kistenzimmer.',
      'pixel: Schau, ein Wegweiser! Tipp ihn an und such dir Ort und Freunde aus.',
    ]);

    expect((await post(child.id, 'board', device, { connection, open: true })).json()).toEqual({ ok: true });
    const moved = await post(child.id, 'move', device, {
      connection,
      backdrop: 'cutter',
      cast: ['mimi', 'knurr', 'flora'],
    });
    expect(moved.json()).toEqual({ ok: true });
    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 4);
    expect(stream.of('stage')).toEqual([
      {
        type: 'stage',
        place: { id: 'cutter', name: 'Kutter im Hafen', art: 'cutter', price: 0, open: true },
        cast: [
          expect.objectContaining({ id: 'mimi', name: 'Mimi', role: 'Maus', rig: 'mimi' }),
          expect.objectContaining({ id: 'knurr', name: "Käpt'n Knurr", role: 'Kater, Seefahrer', rig: 'knurr' }),
          expect.objectContaining({ id: 'flora', name: 'Flora', role: 'Füchsin, Forscherin', rig: 'flora' }),
        ],
        board: expect.objectContaining({ fresh: false }),
      },
    ]);
    expect(stream.lines().slice(2)).toEqual([
      'knurr: Da sind wir, Kim! Hier ist: Kutter im Hafen.',
      "mimi: Hier gefällt es mir, Käpt'n Knurr.",
    ]);

    // The page comes back later and finds the room where the child left it.
    const again = (await h.request('GET', `/api/room/${child.id}`, { cookie: device })).json();
    expect(again).toMatchObject({ place: { id: 'cutter' }, cast: [{ id: 'mimi' }, { id: 'knurr' }, { id: 'flora' }] });
  });

  it('takes a choice only from the device that holds the room, and only what is on offer', async () => {
    const { child, device, connection } = await secondVisit();
    const choice = { backdrop: 'bakery', cast: ['bolle', 'pixel', 'mimi'] };
    expect((await post(child.id, 'move', device, { connection: 'guess', ...choice })).statusCode).toBe(409);
    expect((await post(child.id, 'board', device, { connection: 'guess', open: true })).statusCode).toBe(409);
    for (const body of [
      { connection, backdrop: 'bakery', cast: ['bolle', 'pixel'] },
      { connection, backdrop: 'bakery', cast: 'bolle' },
      { connection, backdrop: '', cast: ['bolle', 'pixel', 'mimi'] },
      { connection, backdrop: 'bakery', cast: Array.from({ length: 8 }, (_, index) => `c${index}`) },
      { connection, cast: ['bolle', 'pixel', 'mimi'] },
    ]) {
      const response = await post(child.id, 'move', device, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await post(child.id, 'board', device, { connection, open: 'yes' })).statusCode).toBe(400);
    for (const body of [
      { connection, backdrop: 'moon-base', cast: ['bolle', 'pixel', 'mimi'] },
      { connection, backdrop: 'bakery', cast: ['bolle', 'pixel', 'ghost'] },
      { connection, backdrop: 'bakery', cast: ['bolle', 'pixel', 'pixel'] },
    ]) {
      const response = await post(child.id, 'move', device, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(409);
      expect(response.json().error).toBe('not_on_offer');
    }
    expect(rooms.getRoomSetup(h.db, child.id).backdrop).toBeNull();
    expect(h.llm.calls).toHaveLength(1);
  });

  it('is not there on the first visit', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const { stream, connection, ready } = await connected(child.id, device);
    expect(ready.snapshot.board).toBeNull();
    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 3);
    expect((await post(child.id, 'board', device, { connection, open: true })).statusCode).toBe(409);
    const moved = await post(child.id, 'move', device, {
      connection,
      backdrop: 'bakery',
      cast: ['bolle', 'pixel', 'mimi'],
    });
    expect(moved.statusCode).toBe(409);
    expect(stream.of('stage')).toHaveLength(0);
  });
});

describe('characters the parents exclude', () => {
  const exclude = (childId: string, cookie: string, excluded: unknown) =>
    h.request('PUT', `/api/parent/children/${childId}/exclusions`, { cookie, body: { excluded } });

  it('are set in the parent area only, and at least three stay allowed', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child, device } = h.addChild();
    expect((await exclude(child.id, '', ['pixel'])).statusCode).toBe(401);
    expect((await exclude(child.id, device, ['pixel'])).statusCode).toBe(401);
    expect((await exclude('unknown', parent, ['pixel'])).statusCode).toBe(404);
    expect((await exclude(child.id, parent, 'pixel')).statusCode).toBe(400);
    // Two would be left: one fewer than a room needs.
    for (const list of [shipped().slice(2), ['ghost'], ['pixel', 'pixel']]) {
      const response = await exclude(child.id, parent, list);
      expect(response.statusCode, list.join()).toBe(409);
      expect(response.json().error).toBe('too_few_characters');
    }
    expect(rooms.getRoomSetup(h.db, child.id).excluded).toEqual([]);

    expect((await exclude(child.id, parent, ['pixel', 'mimi'])).json()).toEqual({
      childId: child.id,
      place: 'box-room',
      cast: ['bolle', 'flora', 'knurr'],
      excluded: ['pixel', 'mimi'],
      questTypesOff: [],
      day: { limit: 30, extra: 0, used: 0 },
    });
    // Allowing a character again does not put it back into the room. The child can seat it again.
    expect((await exclude(child.id, parent, [])).json()).toMatchObject({
      cast: ['bolle', 'flora', 'knurr'],
      excluded: [],
    });
  });

  it('leave the room at once, cannot be chosen, and the room fills up if it gets too small', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child, device } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - 24 * 60 * MINUTE);
    rooms.saveRoomChoice(h.db, child.id, 'tree-house', ['mimi', 'knurr', 'flora']);
    const { stream, connection } = await connected(child.id, device);
    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 2);
    expect(stream.lines()[0]).toMatch(/^flora: /);

    expect((await exclude(child.id, parent, ['knurr'])).json()).toMatchObject({
      place: 'tree-house',
      cast: ['mimi', 'flora', 'bolle'],
    });
    await stream.until(() => stream.of('stage').length === 1);
    const [stage] = stream.of('stage');
    expect(stage?.cast.map((character) => character.id)).toEqual(['mimi', 'flora', 'bolle']);
    expect(stage?.board?.characters.map((character) => character.id)).toEqual(shipped('knurr'));
    // Excluding calls no model and plays no scene.
    await h.clock.advance(1000);
    expect(h.llm.calls).toHaveLength(1);

    const body = { connection, backdrop: 'tree-house', cast: ['mimi', 'flora', 'knurr'] };
    const refused = await post(child.id, 'move', device, body);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toBe('not_on_offer');
  });

  it('are listed for the parents with place and cast of every child, in the language asked for', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const kimi = h.addChild();
    const sam = h.addChild({ nickname: 'Sam' });
    rooms.saveRoomChoice(h.db, sam.child.id, 'bakery', ['bolle', 'mimi', 'pixel']);
    await exclude(sam.child.id, parent, ['knurr']);

    const overview = (await h.request('GET', '/api/parent/overview?language=de', { cookie: parent })).json();
    expect(overview.rooms).toEqual([
      {
        childId: kimi.child.id,
        place: 'box-room',
        cast: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'],
        excluded: [],
        questTypesOff: [],
        day: { limit: 30, extra: 0, used: 0 },
      },
      {
        childId: sam.child.id,
        place: 'bakery',
        cast: ['bolle', 'mimi', 'pixel'],
        excluded: ['knurr'],
        questTypesOff: [],
        day: { limit: 30, extra: 0, used: 0 },
      },
    ]);
    expect(overview.places.map((place: { name: string }) => place.name)).toEqual([
      'Kistenzimmer',
      'Backstube',
      'Baumhaus',
      'Kutter im Hafen',
      'Werkstatt',
      'Leseecke',
      'Sternwarte',
      'Garten',
    ]);
    expect(overview.characters[0]).toEqual({
      id: 'bolle',
      name: 'Bolle',
      role: 'Bär, Bäcker',
      rig: 'bolle',
      voice: { pitch: 138, pace: 0.85, timbre: 'warm' },
      intro: 'Der gemütliche Bäckerbär. Herzlich, geduldig und immer ein bisschen mit Mehl bestäubt.',
    });
    const english = (await h.request('GET', '/api/parent/overview', { cookie: parent })).json();
    expect(english.characters[0].role).toBe('bear, baker');
    expect(english.places[1].name).toBe('Bakery');
    expect((await h.request('GET', '/api/parent/overview?language=xx', { cookie: parent })).statusCode).toBe(400);
  });
});

describe('profile changes', () => {
  it('close an open room, and deleting a profile removes its conversation', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child, device } = h.addChild();
    const first = await connected(child.id, device);
    await h.clock.advance(MINUTE / 2);
    await first.stream.until(() => first.stream.lines().length === 3);

    const edited = await h.request('PUT', `/api/parent/children/${child.id}`, {
      cookie: parent,
      body: { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'en', readingLevel: 1 },
    });
    expect(edited.statusCode).toBe(200);
    await first.stream.until(() => first.stream.state.ended);
    expect(h.app.rooms.find(child.id)).toBeNull();

    const second = await connected(child.id, device);
    expect(second.ready.snapshot.language).toBe('en');
    await h.clock.advance(MINUTE / 2);
    expect(rooms.countMessages(h.db, child.id)).toBeGreaterThan(2);
    expect(h.db.prepare('SELECT sum(calls) AS calls FROM usage WHERE child_id = ?').get(child.id)).toEqual({
      calls: 2,
    });

    expect((await h.request('DELETE', `/api/parent/children/${child.id}`, { cookie: parent })).statusCode).toBe(200);
    await second.stream.until(() => second.stream.state.ended);
    expect(h.db.prepare('SELECT count(*) AS rows FROM messages').get()).toEqual({ rows: 0 });
    expect(h.db.prepare('SELECT count(*) AS rows FROM play_sessions').get()).toEqual({ rows: 0 });
    expect(h.db.prepare('SELECT child_id, sum(calls) AS calls FROM usage').get()).toEqual({ child_id: '', calls: 2 });
  });
});

describe('the helpline card', () => {
  const setCountry = (cookie: string, country: unknown) =>
    h.request('PUT', '/api/parent/helpline', { cookie, body: { country } });

  it('gets its country in the parent area, and only one with a checked entry', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { device } = h.addChild();
    expect((await setCountry('', 'DE')).statusCode).toBe(401);
    expect((await setCountry(device, 'DE')).statusCode).toBe(401);
    for (const invalid of ['de', 'Germany', 'DEU', 7, undefined]) {
      expect((await setCountry(parent, invalid)).statusCode, String(invalid)).toBe(400);
    }
    // A country code that is well-formed but has no entry in the repository.
    expect((await setCountry(parent, 'XX')).statusCode).toBe(404);
    expect(rooms.helplineCountry(h.db)).toBeNull();
    expect(h.app.rooms.helpline()).toBeNull();

    expect((await setCountry(parent, 'DE')).statusCode).toBe(200);
    expect(h.app.rooms.helpline()).toEqual({ name: 'Nummer gegen Kummer', number: '116 111' });
    const { helpline } = (await h.request('GET', '/api/parent/overview', { cookie: parent })).json();
    expect(helpline.country).toBe('DE');
    expect(helpline.entries).toHaveLength(16);
    expect(helpline.entries).toContainEqual({
      country: 'GB',
      name: 'Childline',
      number: '0800 1111',
      // The numbers are checked again before every release, so the day itself is not fixed here.
      verified: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });

    expect((await setCountry(parent, null)).statusCode).toBe(200);
    expect(h.app.rooms.helpline()).toBeNull();
  });

  it('reaches the child view over the live channel and with the snapshot of a device that joins later', async () => {
    h = await harness();
    rooms.setHelplineCountry(h.db, 'CH');
    const { child, device } = h.addChild();
    const { stream, connection, ready } = await connected(child.id, device);
    expect(ready.snapshot.helpline).toBeNull();
    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 3);

    h.llm.next(
      answer.ok({
        bubbles: [{ speaker: 'mimi', text: 'Ähm, das tut mir leid. Schau, da ist eine Karte.', to: 'child' }],
        reactions: [],
        quest: { state: 'none', contributionCounts: false },
        assessment: { level: 'serious', topic: 'violence', homeRelated: false, paraphrase: null },
      }),
    );
    const body = { connection, text: 'Jemand tut mir weh', to: null };
    expect((await post(child.id, 'messages', device, body)).statusCode).toBe(200);
    await h.clock.advance(0);
    await stream.until(() => stream.of('helpline').length === 1);
    const card = { entry: { name: 'Pro Juventute', number: '147' } };
    expect(stream.of('helpline')).toEqual([{ type: 'helpline', card }]);

    expect((await h.request('GET', `/api/room/${child.id}`, { cookie: device })).json().helpline).toEqual(card);
    const second = await connected(child.id, device);
    expect(second.ready.snapshot.helpline).toEqual(card);
  });
});

describe("resetting a child's memory", () => {
  const reset = (childId: string, cookie: string) =>
    h.request('POST', `/api/parent/children/${childId}/memory/reset`, { cookie });

  it('is for parents only, empties the memory, closes the open room and is logged', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child, device } = h.addChild();
    const sibling = h.addChild({ nickname: 'Robin', avatar: 'moon' });
    for (const id of [child.id, sibling.child.id]) {
      const session = rooms.startPlaySession(h.db, id, h.clock.now);
      rooms.endPlaySession(h.db, session, 'left', h.clock.now, { backdrop: 'box-room', cast: ['bolle'] });
      memories.applyDigest(
        h.db,
        { id: session, childId: id, at: h.clock.now, backdrop: 'box-room' },
        {
          episode: 'War da.',
          facts: [{ op: 'add', text: 'Mag Fußball.' }],
          threads: [],
          notes: [],
          parentLine: null,
          topics: [],
        },
        h.clock.now,
      );
    }
    expect((await reset(child.id, '')).statusCode).toBe(401);
    expect((await reset(child.id, device)).statusCode).toBe(401);
    expect((await reset('unknown', parent)).statusCode).toBe(404);
    expect(memories.loadMemory(h.db, child.id, h.clock.now).facts).toHaveLength(1);

    // The child is in the room and has written something that no digest has seen yet.
    const { stream, connection } = await connected(child.id, device);
    await h.clock.advance(MINUTE / 2);
    await stream.until(() => stream.lines().length === 3);
    await post(child.id, 'messages', device, { connection, text: 'Ich habe einen Hund', to: null });
    await h.clock.advance(MINUTE / 2);
    const calls = h.llm.calls.length;

    expect((await reset(child.id, parent)).statusCode).toBe(200);
    await stream.until(() => stream.state.ended);
    expect(stream.events.at(-1)).toEqual({ type: 'closed', reason: 'left' });
    expect(h.app.rooms.find(child.id)).toBeNull();
    await h.app.rooms.digester.idle();
    // The visit that was cut short leaves no digest behind, and no model was asked for one.
    expect(h.llm.calls).toHaveLength(calls);
    expect(memories.loadMemory(h.db, child.id, h.clock.now)).toEqual(memories.EMPTY_MEMORY);
    expect(memories.sessionsToDigest(h.db, child.id)).toEqual([]);
    // What was said stays in the history of the child view, and the sibling's memory is untouched.
    expect(rooms.history(h.db, child.id, 50).map((message) => message.text)).toContain('Ich habe einen Hund');
    expect(memories.loadMemory(h.db, sibling.child.id, h.clock.now).facts).toHaveLength(1);
    expect(memories.listParentActions(h.db)).toEqual([
      { at: h.clock.now, parentName: 'Alex', action: 'memory-reset', subject: 'Kim' },
    ]);
  });

  it('shares the log with the other actions that have consequences', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child } = h.addChild();
    const { devices } = (await h.request('GET', '/api/parent/overview', { cookie: parent })).json();
    expect((await h.request('DELETE', `/api/parent/devices/${devices[0].id}`, { cookie: parent })).statusCode).toBe(
      200,
    );
    expect((await h.request('DELETE', `/api/parent/devices/${devices[0].id}`, { cookie: parent })).statusCode).toBe(
      404,
    );
    h.clock.now += MINUTE;
    expect((await h.request('DELETE', `/api/parent/children/${child.id}`, { cookie: parent })).statusCode).toBe(200);
    expect((await h.request('DELETE', `/api/parent/children/${child.id}`, { cookie: parent })).statusCode).toBe(404);
    expect(memories.listParentActions(h.db)).toEqual([
      { at: h.clock.now, parentName: 'Alex', action: 'profile-deleted', subject: 'Kim' },
      { at: h.clock.now - MINUTE, parentName: 'Alex', action: 'device-revoked', subject: 'Laptop' },
    ]);
  });
});
