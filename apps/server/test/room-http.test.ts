import type { AddressInfo } from 'node:net';
import type { RoomEvent } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { IDLE_AFTER } from '../src/engine/room.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, MINUTE } from './helpers.ts';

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
    expect(room.cast).toContainEqual({ id: 'knurr', name: "Käpt'n Knurr", role: 'Kater, Seefahrer', rig: 'knurr' });
    expect(h.llm.calls).toHaveLength(0);
    expect(h.app.rooms.find(child.id)).toBeNull();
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
