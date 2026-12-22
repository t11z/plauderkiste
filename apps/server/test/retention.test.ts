import { type Child, type ParentOverview, type Scene, VERBATIM_DAYS_DEFAULT } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { SessionDigest } from '../src/engine/memory.ts';
import * as memories from '../src/memory-store.ts';
import * as rooms from '../src/room-store.ts';
import { answer, type Harness, harness, listener, MINUTE } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const DAY = 24 * 60 * MINUTE;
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

const DIGEST: SessionDigest = {
  episode: [{ text: 'Kim erzählte von Bello, dem Hund.', delicate: false }],
  facts: [{ op: 'add', id: null, text: 'Hat einen Hund namens Bello.' }],
  openThreads: [],
  relationNotes: [],
  parentTopics: [{ text: 'ein Hund', delicate: false }],
  topics: [],
};

/** A line that was written at some time, outside any room. */
function wrote(child: Child, sessionId: string, text: string, at: number): string {
  return rooms.addMessage(h.db, { childId: child.id, sessionId, at, author: 'child', text, to: null }).id;
}

const lines = (child: Child) => rooms.history(h.db, child.id, 50).map((message) => message.text);

let connections = 0;

/** The child comes in, writes one line, gets an answer, and may leave through the door. */
async function visit(child: Child, text: string, assessment: Scene['assessment'] = calm) {
  h.llm.next(answer.ok(scene([['bolle', 'Hallo Kim!']])));
  const room = h.app.rooms.enter(child);
  connections += 1;
  room.attach(listener(`connection-${connections}`).subscriber);
  await h.clock.advance(20_000);
  h.llm.next(answer.ok(scene([['pixel', 'Aha!']], assessment)));
  room.message(text, null);
  await h.clock.advance(20_000);
  return {
    room,
    async leave(digest: SessionDigest | null = DIGEST) {
      if (digest) h.llm.next(answer.ok(digest));
      else h.llm.next(answer.fail('unreachable'));
      room.end('left');
      await h.app.rooms.digester.idle();
    },
  };
}

describe('how long the wording is kept', () => {
  it('is thirty days unless the parents set another time', async () => {
    h = await harness();
    const { child } = h.addChild();
    const session = rooms.startPlaySession(h.db, child.id, h.clock.now - 40 * DAY);
    wrote(child, session, 'vor 31 Tagen', h.clock.now - 31 * DAY);
    wrote(child, session, 'vor 29 Tagen', h.clock.now - 29 * DAY);
    wrote(child, session, 'vor 8 Tagen', h.clock.now - 8 * DAY);
    wrote(child, session, 'vor 6 Tagen', h.clock.now - 6 * DAY);

    expect(rooms.verbatimDays(h.db)).toBe(VERBATIM_DAYS_DEFAULT);
    expect(rooms.purgeVerbatim(h.db, h.clock.now)).toBe(1);
    expect(lines(child)).toEqual(['vor 29 Tagen', 'vor 8 Tagen', 'vor 6 Tagen']);

    rooms.setVerbatimDays(h.db, 7);
    expect(rooms.verbatimDays(h.db)).toBe(7);
    expect(rooms.purgeVerbatim(h.db, h.clock.now)).toBe(2);
    expect(lines(child)).toEqual(['vor 6 Tagen']);

    // The default is not stored, so a later version may change it for those who never chose.
    rooms.setVerbatimDays(h.db, VERBATIM_DAYS_DEFAULT);
    expect(rooms.getSetting(h.db, 'verbatim.days')).toBeNull();
  });

  it('can be nothing beyond the visit: the lines go once the visit is over and summed up, and not before', async () => {
    h = await harness();
    rooms.setVerbatimDays(h.db, 0);
    const { child } = h.addChild();
    rooms.markIntroduced(h.db, child.id, h.clock.now - DAY);
    const first = await visit(child, 'Ich habe einen Hund namens Bello');
    // The room shows them, and the director and the digest read them.
    rooms.purgeVerbatim(h.db, h.clock.now);
    expect(lines(child)).toEqual(['Hallo Kim!', 'Ich habe einen Hund namens Bello', 'Aha!']);

    await first.leave();
    expect(lines(child)).toEqual([]);
    // What the characters remember is not the wording, and stays.
    const memory = memories.loadMemory(h.db, child.id, h.clock.now);
    expect(memory.facts.map((fact) => fact.text)).toEqual(['Hat einen Hund namens Bello.']);
    expect(memory.episodes).toMatchObject([{ text: 'Kim erzählte von Bello, dem Hund.' }]);

    // The next visit begins with an empty page, and the director is told what the memory holds.
    await h.clock.advance(DAY);
    const second = await visit(child, 'Bello hat heute gebellt');
    expect(lines(child)).toEqual(['Hallo Kim!', 'Bello hat heute gebellt', 'Aha!']);
    const greeting = h.llm.calls.at(-2)?.request.prompt ?? '';
    expect(greeting).not.toContain('Ich habe einen Hund namens Bello');
    expect(greeting).toContain('Hat einen Hund namens Bello.');
    await second.leave();
    expect(lines(child)).toEqual([]);
  });

  it('keeps the lines of a visit whose summary is still owed, and lets them go when it is given up', async () => {
    h = await harness();
    rooms.setVerbatimDays(h.db, 0);
    const { child } = h.addChild();
    const first = await visit(child, 'Ich habe einen Hund namens Bello');
    await first.leave(null);
    expect(h.db.prepare('SELECT digested_at FROM play_sessions').get()).toEqual({ digested_at: null });
    expect(lines(child)).toContain('Ich habe einen Hund namens Bello');

    const session = (h.db.prepare('SELECT id FROM play_sessions').get() as { id: string }).id;
    memories.skipDigest(h.db, session, h.clock.now);
    rooms.purgeVerbatim(h.db, h.clock.now);
    expect(lines(child)).toEqual([]);
  });

  it('leaves a serious note with its sentence, and the wording of it only as long as the wording is kept', async () => {
    h = await harness();
    rooms.setVerbatimDays(h.db, 0);
    rooms.setVerbatimOnSerious(h.db, true);
    const parent = h.signIn(h.parentId);
    const { child } = h.addChild();
    const flag = async () => {
      const response = await h.request('GET', `/api/parent/children/${child.id}/report`, { cookie: parent });
      return (response.json() as { flags: Array<{ paraphrase: string | null; verbatim: string | null }> }).flags[0];
    };
    const running = await visit(child, 'In der Schule hauen mich die Großen', serious);
    expect(await flag()).toMatchObject({
      paraphrase: serious.paraphrase,
      verbatim: 'In der Schule hauen mich die Großen',
    });
    await running.leave();
    expect(await flag()).toMatchObject({ paraphrase: serious.paraphrase, verbatim: null });
  });
});

describe('the route for the retention', () => {
  const put = (cookie: string | undefined, body: unknown) =>
    h.request('PUT', '/api/parent/retention', { cookie, body });

  it('is for parents only and takes whole days from zero to ninety', async () => {
    h = await harness();
    const { device } = h.addChild();
    const parent = h.signIn(h.parentId);
    for (const cookie of [undefined, device]) expect((await put(cookie, { days: 7 })).statusCode).toBe(401);
    for (const body of [{}, { days: -1 }, { days: 91 }, { days: 1.5 }, { days: '7' }, { days: null }]) {
      expect((await put(parent, body)).statusCode, JSON.stringify(body)).toBe(400);
    }
    expect(rooms.verbatimDays(h.db)).toBe(VERBATIM_DAYS_DEFAULT);
    for (const days of [0, 1, 90]) {
      expect((await put(parent, { days })).statusCode).toBe(200);
      expect(rooms.verbatimDays(h.db)).toBe(days);
    }
  });

  it('holds at once, is shown in the overview, and is logged with the account when it changes', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const { child } = h.addChild();
    const session = rooms.startPlaySession(h.db, child.id, h.clock.now - 20 * DAY);
    wrote(child, session, 'vor 20 Tagen', h.clock.now - 20 * DAY);
    wrote(child, session, 'vor 3 Tagen', h.clock.now - 3 * DAY);
    const shown = async () =>
      ((await h.request('GET', '/api/parent/overview', { cookie: parent })).json() as ParentOverview).verbatimDays;
    expect(await shown()).toBe(30);

    await put(parent, { days: 14 });
    expect(await shown()).toBe(14);
    expect(lines(child)).toEqual(['vor 3 Tagen']);
    await put(parent, { days: 14 });
    await put(parent, { days: 60 });
    // A longer time brings nothing back.
    expect(lines(child)).toEqual(['vor 3 Tagen']);
    expect(
      memories.listParentActions(h.db, 10).map((entry) => [entry.parentName, entry.action, entry.subject]),
    ).toEqual([
      ['Alex', 'retention-changed', '60'],
      ['Alex', 'retention-changed', '14'],
    ]);
  });
});

describe('the tokens of past days', () => {
  it('are deleted after thirteen months', async () => {
    h = await harness({ start: new Date(2026, 11, 22, 12).getTime() });
    const use = (year: number, month: number, day: number) =>
      rooms.addUsage(h.db, {
        day: rooms.localDay(new Date(year, month - 1, day, 12).getTime()),
        childId: null,
        task: 'dialogue',
        provider: 'anthropic',
        model: 'claude-haiku-5-5',
        inputTokens: 100,
        cachedInputTokens: 0,
        outputTokens: 20,
        estimated: false,
      });
    use(2025, 10, 30);
    use(2025, 11, 21);
    use(2025, 11, 22);
    use(2026, 12, 22);
    expect(rooms.purgeUsage(h.db, h.clock.now)).toBe(2);
    expect(h.db.prepare('SELECT day FROM usage ORDER BY day').all()).toEqual([
      { day: '2025-11-22' },
      { day: '2026-12-22' },
    ]);
  });
});
