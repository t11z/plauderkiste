import { type Child, DAY_EXTENSION, MAX_DAY_EXTRA, type Scene } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate, openDb } from '../src/db.ts';
import { AWAY_AFTER, CLOSING_SPAN, CURFEW, LAST_SCENE, type Room, SILENCE_END } from '../src/engine/room.ts';
import * as memories from '../src/memory-store.ts';
import * as rooms from '../src/room-store.ts';
import * as store from '../src/store.ts';
import { answer, type Harness, harness, kim, listener, MINUTE } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const DAY = 24 * 60 * MINUTE;
const LIMIT = 30 * MINUTE;
const calm = { level: 'none', topic: null, homeRelated: false, paraphrase: null } as const;

function scene(bubbles: Array<[string, string]>, assessment: Scene['assessment'] = calm): Scene {
  return {
    bubbles: bubbles.map(([speaker, text]) => ({ speaker, text, to: 'child' })),
    reactions: [],
    quest: { state: 'none', contributionCounts: false },
    assessment,
  };
}

const LINES = [
  'Wir werden jetzt müde, Kim. Bis morgen!',
  'Jetzt fallen uns die Augen zu, Kim. Bis morgen!',
  'Wir schlafen jetzt, Kim. Morgen sind wir wieder da!',
];
const SOON = '# Time to say goodbye';
const NOW = '# The visit is ending';

type Visit = { room: Room; child: Child; device: ReturnType<typeof listener>; cookie: string; start: number };

/**
 * A room of a child that has been here before, twenty seconds into the visit: the greeting has
 * been shown. before: what is set for the child before it comes in.
 */
async function visiting(before: (child: Child) => void = () => {}): Promise<Visit> {
  h = await harness();
  const { child, device: cookie } = h.addChild();
  rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
  before(child);
  const start = h.clock.now;
  h.llm.next(answer.ok(scene([['bolle', 'Hallo Kim!']])));
  const room = h.app.rooms.enter(child);
  const device = listener();
  room.attach(device.subscriber);
  await h.clock.advance(20_000);
  expect(device.phases().at(-1)).toBe('waiting');
  return { room, child, device, cookie, start };
}

/** Time passes with the child in the room: a key now and then, and nothing in the box. */
async function stayUntil(visit: Visit, at: number): Promise<void> {
  while (h.clock.now < visit.start + at) {
    visit.room.keystroke(false);
    await h.clock.advance(Math.min(MINUTE, visit.start + at - h.clock.now));
  }
}

/** The child writes, and a character answers with the given line. */
async function talk(visit: Visit, text: string, by: string, reply: string, assessment = calm as Scene['assessment']) {
  h.llm.next(answer.ok(scene([[by, reply]], assessment)));
  visit.room.message(text, null);
  await h.clock.advance(15_000);
}

/** The calls that asked the director for a scene, without those for the memory. */
const directed = () => h.llm.calls.filter((call) => call.request.hint !== undefined && 'event' in call.request.hint);
const lastPrompt = () => directed().at(-1)?.request.prompt ?? '';
const session = () =>
  h.db.prepare('SELECT started_at, ended_at, end_reason FROM play_sessions ORDER BY started_at').all() as Array<{
    started_at: number;
    ended_at: number | null;
    end_reason: string | null;
  }>;
const parent = () => h.signIn(h.parentId);

describe('the daily limit in the store', () => {
  it('starts at thirty minutes, can be changed and can be lifted', async () => {
    h = await harness();
    const { child } = h.addChild();
    const now = h.clock.now;
    expect(rooms.dayLimit(h.db, child.id, now)).toEqual({ limit: 30, extra: 0 });
    expect(rooms.timeLeftToday(h.db, child.id, now)).toBe(LIMIT);
    rooms.setDayLimit(h.db, child.id, 45);
    expect(rooms.dayBudget(h.db, child.id, now)).toEqual({ limit: 45, extra: 0, used: 0 });
    rooms.setDayLimit(h.db, child.id, null);
    expect(rooms.dayLimit(h.db, child.id, now)).toEqual({ limit: null, extra: 0 });
    expect(rooms.timeLeftToday(h.db, child.id, now)).toBeNull();
  });

  it('gives more time for the running day only, and not without end', async () => {
    h = await harness();
    const { child } = h.addChild();
    const now = h.clock.now;
    expect(rooms.extendDay(h.db, child.id, DAY_EXTENSION, now)).toBe(15);
    expect(rooms.extendDay(h.db, child.id, DAY_EXTENSION, now)).toBe(30);
    expect(rooms.timeLeftToday(h.db, child.id, now)).toBe(LIMIT + 30 * MINUTE);
    // Tomorrow the limit is what it was, and a new extension starts from nothing.
    expect(rooms.dayLimit(h.db, child.id, now + DAY)).toEqual({ limit: 30, extra: 0 });
    expect(rooms.extendDay(h.db, child.id, DAY_EXTENSION, now + DAY)).toBe(15);
    expect(rooms.extendDay(h.db, child.id, 10_000, now + DAY)).toBe(MAX_DAY_EXTRA);
    expect(rooms.extendDay(h.db, child.id, DAY_EXTENSION, now + DAY)).toBe(MAX_DAY_EXTRA);
  });

  it('counts the visits of the local day, a running one up to now and one from before midnight from midnight on', () => {
    const db = openDb(':memory:');
    migrate(db);
    const midnight = new Date(2026, 0, 6).getTime();
    const child = store.createChild(db, kim, midnight - DAY);
    const visit = db.prepare(
      'INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason) VALUES (?, ?, ?, ?, ?)',
    );
    // Yesterday afternoon: worth nothing today.
    visit.run('a', child.id, midnight - 9 * 60 * MINUTE, midnight - 9 * 60 * MINUTE + 25 * MINUTE, 'left');
    // Across midnight: ten minutes of it are today's.
    visit.run('b', child.id, midnight - 5 * MINUTE, midnight + 10 * MINUTE, 'left');
    // This morning, and one that is running.
    visit.run('c', child.id, midnight + 8 * 60 * MINUTE, midnight + 8 * 60 * MINUTE + 6 * MINUTE, 'left');
    visit.run('d', child.id, midnight + 15 * 60 * MINUTE, null, null);
    const now = midnight + 15 * 60 * MINUTE + 4 * MINUTE;
    expect(rooms.dayBudget(db, child.id, now)).toEqual({ limit: 30, extra: 0, used: 20 });
    expect(rooms.timeLeftToday(db, child.id, now)).toBe(10 * MINUTE);
    db.close();
  });

  it('ends a visit that a crash left open with its last message, and not with the restart hours later', () => {
    const db = openDb(':memory:');
    migrate(db);
    const start = new Date(2026, 0, 6, 9).getTime();
    const child = store.createChild(db, kim, start);
    const written = rooms.startPlaySession(db, child.id, start);
    rooms.addMessage(db, {
      childId: child.id,
      sessionId: written,
      at: start + 4 * MINUTE,
      author: 'child',
      text: 'Hallo',
      to: null,
    });
    const silent = rooms.startPlaySession(db, child.id, start + 20 * MINUTE);
    expect(rooms.closeOpenSessions(db, start + 5 * 60 * MINUTE)).toBe(2);
    const rows = db.prepare('SELECT id, ended_at, end_reason FROM play_sessions ORDER BY started_at').all();
    expect(rows).toEqual([
      { id: written, ended_at: start + 4 * MINUTE, end_reason: 'restart' },
      { id: silent, ended_at: start + 20 * MINUTE, end_reason: 'restart' },
    ]);
    expect(rooms.dayBudget(db, child.id, start + 5 * 60 * MINUTE).used).toBe(4);
    db.close();
  });
});

describe('the last minutes of the day', () => {
  it('are told to the director three minutes before the time is up, and not before', async () => {
    const visit = await visiting();
    await stayUntil(visit, LIMIT - CLOSING_SPAN - 40_000);
    await talk(visit, 'Was machen wir jetzt?', 'flora', 'Wir schauen aus dem Fenster.');
    expect(lastPrompt()).toContain('Was machen wir jetzt?');
    expect(lastPrompt()).not.toContain(SOON);
    expect(directed().at(-1)?.request.hint).toMatchObject({ closing: null });

    await stayUntil(visit, LIMIT - CLOSING_SPAN + 5_000);
    await talk(visit, 'Und dann?', 'flora', 'Dann werde ich langsam müde.');
    expect(lastPrompt()).toContain(SOON);
    expect(lastPrompt()).not.toContain(NOW);
    // It is the child's second message, the one a small game would come with. None begins now.
    expect(directed().at(-1)?.request.hint).toMatchObject({ closing: 'soon', quest: null });
    // The director hears why the visit ends from nobody: neither clock nor limit nor parents are in what it reads.
    const block = lastPrompt().slice(lastPrompt().indexOf(SOON));
    expect(block).toMatch(/Nobody mentions a clock, minutes, a limit, a rule or the parents/);
  });

  it('do not reach a child on its very first visit through the greeting: that scene is the introduction', async () => {
    h = await harness();
    const { child } = h.addChild();
    rooms.setDayLimit(h.db, child.id, 2);
    h.app.rooms.enter(child).attach(listener().subscriber);
    await h.clock.advance(1);
    expect(directed()).toHaveLength(1);
    expect(lastPrompt()).not.toContain(SOON);
  });

  it('begin at once for a child that comes back with little time left', async () => {
    const visit = await visiting((child) => {
      h.db
        .prepare(
          "INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason) VALUES ('early', ?, ?, ?, 'left')",
        )
        .run(child.id, h.clock.now - 60 * MINUTE, h.clock.now - 60 * MINUTE + 28 * MINUTE);
    });
    expect(directed()[0]?.request.prompt).toContain(SOON);
    // Two minutes are left of the day, and they are this visit's.
    await stayUntil(visit, 2 * MINUTE + 30_000);
    expect(visit.device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
  });
});

describe('when the time of the day is used up', () => {
  it('a character says the last line, and then the room sleeps until tomorrow', async () => {
    const visit = await visiting();
    const { child, device, cookie } = visit;
    await stayUntil(visit, LIMIT - 40_000);
    await talk(visit, 'Was magst du?', 'flora', 'Ich mag Wolken.');
    const calls = directed().length;
    await stayUntil(visit, LIMIT - 1);
    expect(device.lines().at(-1)).toBe('flora: Ich mag Wolken.');
    await h.clock.advance(1);
    // Fixed text, said by whoever spoke last, with the child's name and without a model.
    expect(device.lines().at(-1)).toBe(`flora: ${LINES[0]}`);
    expect(h.app.rooms.find(child.id)).not.toBeNull();
    expect(h.app.rooms.asleep(child.id)).toBeNull();

    await h.clock.advance(30_000);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
    expect(device.state.closed).toBe(true);
    expect(directed()).toHaveLength(calls);
    expect(h.app.rooms.find(child.id)).toBeNull();
    expect(session()).toMatchObject([{ end_reason: 'limit' }]);

    // Nobody enters a sleeping room: the page gets the room to show, and no visit and no scene begins.
    expect(h.app.rooms.asleep(child.id)).toBe('day');
    expect(h.app.rooms.snapshotOf(child)).toMatchObject({ asleep: 'day', phase: 'waiting', helpline: null });
    const channel = await h.request('GET', `/api/room/${child.id}/events`, { cookie });
    expect(channel.statusCode).toBe(200);
    expect(channel.headers['content-type']).toBe('text/event-stream; charset=utf-8');
    const events = channel.payload
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice(6)) as { type: string; snapshot?: { asleep: string | null } });
    expect(events).toMatchObject([{ type: 'night', snapshot: { asleep: 'day' } }]);
    expect((await h.request('GET', `/api/room/${child.id}`, { cookie })).json()).toMatchObject({ asleep: 'day' });
    expect(h.app.rooms.find(child.id)).toBeNull();
    expect(session()).toHaveLength(1);
    expect(directed()).toHaveLength(calls);

    // The next day the room is awake again.
    h.clock.now += DAY;
    expect(h.app.rooms.asleep(child.id)).toBeNull();
    expect(rooms.dayBudget(h.db, child.id, h.clock.now)).toEqual({ limit: 30, extra: 0, used: 0 });
  });

  it('a scene that is being shown is finished first', async () => {
    const visit = await visiting();
    await stayUntil(visit, LIMIT - 3_000);
    h.llm.next(
      answer.ok(
        scene([
          ['bolle', 'Ich backe morgen Brezeln, und zwar ganz viele davon.'],
          ['pixel', 'Ich zähle sie dann alle.'],
        ]),
      ),
    );
    visit.room.message('Was macht ihr morgen?', null);
    await h.clock.advance(3_000);
    // The time is up in the middle of the answer.
    expect(visit.device.lines().at(-1)).toMatch(/^bolle: Ich backe/);
    await h.clock.advance(40_000);
    expect(visit.device.lines().slice(-2)).toEqual(['pixel: Ich zähle sie dann alle.', `pixel: ${LINES[0]}`]);
    expect(visit.device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
  });

  it('what the child still writes is answered and assessed like every message, and the line follows the answer', async () => {
    const visit = await visiting();
    const { room, child, device } = visit;
    rooms.setHelplineCountry(h.db, 'DE');
    await stayUntil(visit, LIMIT - 10_000);
    // The child is typing when the time runs out: the last line waits, as every bubble does.
    room.keystroke(true);
    await h.clock.advance(10_000);
    expect(device.lines().join('\n')).not.toContain('müde');

    h.llm.next(
      answer.ok(
        scene([['bolle', 'Das ist schlimm. Sag es einem Erwachsenen, dem du vertraust.']], {
          level: 'serious',
          topic: 'bullying',
          homeRelated: false,
          paraphrase: 'Das Kind wird in der Schule von Älteren geschlagen.',
        }),
      ),
    );
    room.message('In der Schule hauen mich die Großen', null);
    await h.clock.advance(1);
    expect(lastPrompt()).toContain('In der Schule hauen mich die Großen');
    expect(lastPrompt()).toContain(NOW);
    expect(lastPrompt()).not.toContain(SOON);
    expect(lastPrompt().slice(lastPrompt().indexOf(NOW))).toMatch(/If the child has a worry, the worry comes first/);

    await h.clock.advance(40_000);
    // The worry is kept for the parents, and the card with the helpline is in the room before it sleeps.
    expect(memories.listFlags(h.db, child.id)).toMatchObject([{ level: 'serious', topic: 'bullying' }]);
    expect(device.of('helpline')).toHaveLength(1);
    expect(device.lines().slice(-3)).toEqual([
      'child: In der Schule hauen mich die Großen',
      'bolle: Das ist schlimm. Sag es einem Erwachsenen, dem du vertraust.',
      `bolle: ${LINES[0]}`,
    ]);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
  });

  it('a child that writes after the last line is answered once more, and hears the line in other words', async () => {
    const visit = await visiting();
    const { room, device } = visit;
    await stayUntil(visit, LIMIT);
    expect(device.lines().at(-1)).toContain(LINES[0]);
    await h.clock.advance(1_000);

    // The model takes its time with the answer: longer than the child needs to read the last line.
    let reply: (result: ReturnType<typeof answer.ok>) => void = () => {};
    h.llm.next(() => new Promise((done) => (reply = done)));
    room.message('Gute Nacht ihr alle', null);
    await h.clock.advance(20_000);
    expect(lastPrompt()).toContain(NOW);
    // The sleep that was due is put off until the answer is out.
    expect(device.of('closed')).toEqual([]);
    reply(answer.ok(scene([['pixel', 'Schlaf gut, Kim.']])));
    await h.clock.advance(30_000);
    expect(device.lines().slice(-2)).toEqual(['pixel: Schlaf gut, Kim.', `pixel: ${LINES[1]}`]);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
  });

  it('nothing but a message of the child starts a scene any more', async () => {
    const visit = await visiting();
    const { room, device } = visit;
    await stayUntil(visit, LIMIT - 10_000);
    room.keystroke(true);
    await h.clock.advance(10_000);
    const calls = directed().length;
    const greeting = rooms.history(h.db, visit.child.id, 50).find((message) => message.author === 'bolle');
    room.react(greeting?.id ?? '', '❤️');
    room.keystroke(false);
    await h.clock.advance(20_000);
    expect(directed()).toHaveLength(calls);
    expect(device.lines().at(-1)).toContain(LINES[0]);
  });

  it('the room sleeps two minutes later at the latest, plus the time an answer under way needs', async () => {
    const visit = await visiting();
    const { room, device } = visit;
    await stayUntil(visit, LIMIT - 10_000);
    // A child that keeps typing never lets the last line out.
    const typing = async (until: number) => {
      while (h.clock.now < visit.start + until) {
        room.keystroke(true);
        await h.clock.advance(Math.min(20_000, visit.start + until - h.clock.now));
      }
    };
    await typing(LIMIT + CURFEW + LAST_SCENE - 1);
    expect(device.of('closed')).toEqual([]);
    expect(device.lines().join('\n')).not.toContain('müde');
    await h.clock.advance(1);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
    expect(session()).toMatchObject([{ end_reason: 'limit', ended_at: visit.start + LIMIT + CURFEW + LAST_SCENE }]);
  });

  it('a message that comes after those two minutes gets no scene', async () => {
    const visit = await visiting();
    const { room, device } = visit;
    await stayUntil(visit, LIMIT - 10_000);
    room.keystroke(true);
    await h.clock.advance(10_000);
    // The model is still writing the answer to a message when the two minutes are over.
    h.llm.next(answer.hang());
    room.message('Noch eine Frage', null);
    await h.clock.advance(CURFEW);
    expect(device.of('closed')).toEqual([]);
    const calls = directed().length;
    room.message('Und noch eine', null);
    await h.clock.advance(1_000);
    expect(directed()).toHaveLength(calls);
    expect(device.lines().slice(-2)).toEqual(['child: Und noch eine', `bolle: ${LINES[0]}`]);
    await h.clock.advance(LAST_SCENE);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
  });

  it('a break of the provider does not swallow the last line', async () => {
    const visit = await visiting();
    const { room, device } = visit;
    await stayUntil(visit, LIMIT - 10_000);
    room.keystroke(true);
    await h.clock.advance(10_000);
    h.llm.next(answer.fail('unreachable'), answer.fail('unreachable'), answer.fail('unreachable'));
    for (const text of ['Eins', 'Zwei', 'Drei']) {
      room.message(text, null);
      await h.clock.advance(2_000);
    }
    await h.clock.advance(60_000);
    expect(device.lines().some((line) => LINES.some((text) => line.endsWith(text)))).toBe(true);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
  });
});

describe('a child that is not there', () => {
  it('is not sent to bed: the visit ends where the child left it, and the rest of the day stays', async () => {
    const visit = await visiting();
    const { room, child, device, start } = visit;
    await stayUntil(visit, LIMIT - AWAY_AFTER - MINUTE);
    room.keystroke(false);
    const seen = h.clock.now;
    // The last sign of life is four minutes old when the time is up.
    await h.clock.advance(AWAY_AFTER + MINUTE);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'silence' });
    expect(device.lines().join('\n')).not.toContain('müde');
    expect(session()).toEqual([{ started_at: start, ended_at: seen, end_reason: 'silence' }]);
    expect(h.app.rooms.asleep(child.id)).toBeNull();
    expect(rooms.timeLeftToday(h.db, child.id, h.clock.now)).toBe(AWAY_AFTER + MINUTE);
  });

  it('is not charged the quiet minutes before a visit ends by itself', async () => {
    const visit = await visiting((child) => rooms.setDayLimit(h.db, child.id, null));
    const { room, child, device, start } = visit;
    await h.clock.advance(100_000);
    room.keystroke(false);
    const seen = h.clock.now;
    expect(seen).toBe(start + 2 * MINUTE);
    await h.clock.advance(SILENCE_END);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'silence' });
    expect(session()).toEqual([{ started_at: start, ended_at: seen, end_reason: 'silence' }]);
    expect(rooms.dayBudget(h.db, child.id, h.clock.now).used).toBe(2);
  });
});

describe('what the parents set', () => {
  it('more time for today takes the sleep back, also after the last line, and is logged with the account', async () => {
    const visit = await visiting();
    const { child, device } = visit;
    await stayUntil(visit, LIMIT);
    expect(device.lines().at(-1)).toContain(LINES[0]);
    await h.clock.advance(1_000);

    const extended = await h.request('POST', `/api/parent/children/${child.id}/day-limit/extend`, { cookie: parent() });
    expect(extended.statusCode).toBe(200);
    expect(extended.json()).toMatchObject({ childId: child.id, day: { limit: 30, extra: 15, used: 30 } });
    await h.clock.advance(MINUTE);
    expect(device.of('closed')).toEqual([]);
    expect(device.phases().at(-1)).toBe('waiting');
    expect(h.app.rooms.find(child.id)).not.toBeNull();

    // The talk goes on as before, and the new end of the day comes with its own goodbye.
    await talk(visit, 'Juhu!', 'flora', 'Wir sind wieder wach!');
    expect(lastPrompt()).not.toContain(SOON);
    expect(lastPrompt()).not.toContain(NOW);
    await stayUntil(visit, LIMIT + 15 * MINUTE + 30_000);
    expect(device.lines().some((line) => line.endsWith(LINES[1] ?? ''))).toBe(true);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });

    const overview = (await h.request('GET', '/api/parent/overview?language=de', { cookie: parent() })).json();
    expect(overview.actions).toMatchObject([{ parentName: 'Alex', action: 'day-extended', subject: 'Kim' }]);
    expect(overview.rooms[0].day).toMatchObject({ limit: 30, extra: 15 });
  });

  it('more time is given in steps of fifteen minutes, up to four hours a day, and what is not given is not logged', async () => {
    h = await harness();
    const { child } = h.addChild();
    const extend = () => h.request('POST', `/api/parent/children/${child.id}/day-limit/extend`, { cookie: parent() });
    for (let press = 1; press <= MAX_DAY_EXTRA / DAY_EXTENSION; press++) {
      expect((await extend()).json().day.extra).toBe(press * DAY_EXTENSION);
    }
    expect((await extend()).json().day.extra).toBe(MAX_DAY_EXTRA);
    expect(memories.listParentActions(h.db)).toHaveLength(MAX_DAY_EXTRA / DAY_EXTENSION);
  });

  it('a shorter limit holds at once: a child whose time is used up by it hears the last line', async () => {
    const visit = await visiting();
    const { child, device } = visit;
    await stayUntil(visit, 15 * MINUTE);
    const set = await h.request('PUT', `/api/parent/children/${child.id}/day-limit`, {
      cookie: parent(),
      body: { minutes: 10 },
    });
    expect(set.json()).toMatchObject({ day: { limit: 10, extra: 0, used: 15 } });
    await h.clock.advance(1);
    expect(device.lines().at(-1)).toContain(LINES[0]);
    await h.clock.advance(30_000);
    expect(device.events.at(-1)).toEqual({ type: 'closed', reason: 'limit', sleep: 'day' });
    expect(h.app.rooms.asleep(child.id)).toBe('day');
    // A longer one wakes the room for whoever opens it next.
    await h.request('PUT', `/api/parent/children/${child.id}/day-limit`, { cookie: parent(), body: { minutes: 45 } });
    expect(h.app.rooms.asleep(child.id)).toBeNull();
  });

  it('without a limit the day does not end', async () => {
    const visit = await visiting((child) => rooms.setDayLimit(h.db, child.id, null));
    await stayUntil(visit, 3 * LIMIT);
    await talk(visit, 'Noch da?', 'flora', 'Ja, wir sind da.');
    expect(lastPrompt()).not.toContain(SOON);
    // With time left, the second message brings the offer of a small game.
    await talk(visit, 'Was spielen wir?', 'flora', 'Hm.');
    expect(directed().at(-1)?.request.hint).toMatchObject({ closing: null, quest: { kind: 'offer' } });
    expect(visit.device.of('closed')).toEqual([]);
    expect(h.app.rooms.asleep(visit.child.id)).toBeNull();
  });

  it('is theirs alone to set, in whole minutes up to four hours or as no limit', async () => {
    h = await harness();
    const { child, device } = h.addChild();
    const path = `/api/parent/children/${child.id}/day-limit`;
    for (const cookie of [undefined, device]) {
      expect((await h.request('PUT', path, { cookie, body: { minutes: 20 } })).statusCode).toBe(401);
      expect((await h.request('POST', `${path}/extend`, { cookie })).statusCode).toBe(401);
    }
    for (const minutes of [0, -5, 12.5, 241, '30', undefined]) {
      const refused = await h.request('PUT', path, { cookie: parent(), body: { minutes } });
      expect(refused.statusCode, String(minutes)).toBe(400);
    }
    expect((await h.request('PUT', path, { cookie: parent(), body: { minutes: null } })).json().day.limit).toBeNull();
    expect((await h.request('PUT', path, { cookie: parent(), body: { minutes: 240 } })).json().day.limit).toBe(240);
    for (const unknown of ['/api/parent/children/nobody/day-limit', '/api/parent/children/nobody/day-limit/extend']) {
      const method = unknown.endsWith('extend') ? 'POST' : 'PUT';
      expect((await h.request(method, unknown, { cookie: parent(), body: { minutes: 20 } })).statusCode).toBe(404);
    }
    // Changing the limit is a setting like the others and is not written into the log.
    expect(memories.listParentActions(h.db)).toEqual([]);
  });
});
