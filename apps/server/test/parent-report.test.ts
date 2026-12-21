import type { ChildReport, ParentOverview } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { record } from '../src/engine/typing.ts';
import * as memories from '../src/memory-store.ts';
import * as questRuns from '../src/quest-store.ts';
import * as rooms from '../src/room-store.ts';
import * as typing from '../src/typing-store.ts';
import { type Harness, harness, MINUTE, typed } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

const DAY = 24 * 60 * MINUTE;
/** A Wednesday at noon. The week it lies in begins on Monday 15 June 2026. */
const WEDNESDAY = new Date(2026, 5, 17, 12).getTime();
const at = (day: number, hour: number, minute = 0) => new Date(2026, 5, day, hour, minute).getTime();

const WHERE = { backdrop: 'bakery', cast: ['bolle', 'knurr', 'pixel'] };

/** A visit that is over. Returns the id of the session. */
function visit(childId: string, from: number, until: number | null, line: string | null = null): string {
  const id = rooms.startPlaySession(h.db, childId, from);
  if (until !== null) rooms.endPlaySession(h.db, id, 'left', until, WHERE);
  if (line !== null) h.db.prepare('UPDATE play_sessions SET parent_line = ? WHERE id = ?').run(line, id);
  return id;
}

function finished(childId: string, sessionId: string, quest: string, stars: 1 | 2 | 3, now: number): void {
  const run = questRuns.createRun(h.db, { childId, sessionId, quest, host: 'bolle', params: {}, now });
  questRuns.saveRun(h.db, { ...run, state: 'completed', stars, endedAt: now });
}

function wrote(childId: string, sessionId: string, text: string, now: number, author = 'child'): string {
  return rooms.addMessage(h.db, { childId, sessionId, at: now, author, text, to: null }).id;
}

async function report(childId: string, parent: string, language = 'en'): Promise<ChildReport> {
  const response = await h.request('GET', `/api/parent/children/${childId}/report?language=${language}`, {
    cookie: parent,
  });
  expect(response.statusCode).toBe(200);
  return response.json();
}

async function overview(parent: string): Promise<ParentOverview> {
  return (await h.request('GET', '/api/parent/overview', { cookie: parent })).json();
}

const verbatim = (parent: string, on: boolean) =>
  h.request('PUT', '/api/parent/verbatim', { cookie: parent, body: { on } });

describe('the report about a child in the parent area', () => {
  it('is for a signed-in parent and a child that exists', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child, device } = h.addChild();
    const parent = h.signIn(h.parentId);
    for (const cookie of [undefined, device]) {
      expect((await h.request('GET', `/api/parent/children/${child.id}/report`, { cookie })).statusCode).toBe(401);
      expect((await h.request('POST', `/api/parent/children/${child.id}/flags/seen`, { cookie })).statusCode).toBe(401);
      expect((await h.request('PUT', '/api/parent/verbatim', { cookie, body: { on: true } })).statusCode).toBe(401);
    }
    expect(rooms.verbatimOnSerious(h.db)).toBe(false);
    expect((await h.request('GET', '/api/parent/children/nobody/report', { cookie: parent })).statusCode).toBe(404);
    expect((await h.request('POST', '/api/parent/children/nobody/flags/seen', { cookie: parent })).statusCode).toBe(
      404,
    );
    expect((await h.request('PUT', '/api/parent/verbatim', { cookie: parent, body: { on: 'yes' } })).statusCode).toBe(
      400,
    );
  });

  it('is empty for a child that has not been in the room yet', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild({ language: 'en' });
    const parent = h.signIn(h.parentId);
    expect(await report(child.id, parent)).toEqual({
      summary: { childId: child.id, lastVisit: null, minutesThisWeek: 0, stars: 0, openFlags: 0, openSerious: 0 },
      // English has no letters of its own, so it has no milestone for them.
      typing: {
        thisWeek: '2026-06-15',
        weeks: [],
        keys: [],
        milestones: [
          { kind: 'capitals', reachedAt: null },
          { kind: 'punctuation', reachedAt: null },
          { kind: 'digits', reachedAt: null },
        ],
      },
      visits: [],
      flags: [],
    });
  });

  it('sums up the last visit, the time this week, the stars and the open notes for the list of children', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild();
    const sibling = h.addChild({ nickname: 'Robin' }).child;
    const parent = h.signIn(h.parentId);
    // Last week does not count. A visit across midnight on Sunday counts from Monday on.
    visit(child.id, at(12, 16), at(12, 16, 20));
    visit(child.id, at(14, 23, 50), at(15, 0, 10));
    const tuesday = visit(child.id, at(16, 15), at(16, 15, 25));
    // The child is in the room right now, for five minutes so far.
    visit(child.id, WEDNESDAY - 5 * MINUTE, null);
    finished(child.id, tuesday, 'naming', 2, at(16, 15, 10));
    finished(child.id, tuesday, 'letter-hunt', 1, at(16, 15, 20));
    memories.addFlag(h.db, {
      childId: child.id,
      at: at(16, 15, 5),
      level: 'mild',
      topic: 'friends',
      homeRelated: false,
      paraphrase: null,
    });
    memories.addFlag(h.db, {
      childId: child.id,
      at: at(16, 15, 6),
      level: 'serious',
      topic: 'bullying',
      homeRelated: false,
      paraphrase: 'The child is hit by older children at school.',
    });

    const { children, summaries } = await overview(parent);
    expect(children.map((entry) => entry.id)).toEqual(summaries.map((entry) => entry.childId));
    expect(summaries.find((entry) => entry.childId === child.id)).toEqual({
      childId: child.id,
      lastVisit: WEDNESDAY - 5 * MINUTE,
      minutesThisWeek: 40,
      stars: 3,
      openFlags: 2,
      openSerious: 1,
    });
    expect(summaries.find((entry) => entry.childId === sibling.id)).toEqual({
      childId: sibling.id,
      lastVisit: null,
      minutesThisWeek: 0,
      stars: 0,
      openFlags: 0,
      openSerious: 0,
    });
    expect((await report(child.id, parent)).summary).toEqual(summaries.find((entry) => entry.childId === child.id));
  });

  it('shows half a year of typing week by week, the keys of the newest four weeks and the milestones', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild();
    const parent = h.signIn(h.parentId);
    const session = visit(child.id, WEDNESDAY - 10 * MINUTE, null);
    // The trend begins 25 weeks before this one. A week earlier than that stays out of the report.
    typing.addToWeek(h.db, child.id, '2025-12-15', { strokes: 50, activeMs: 60_000, messages: 4 });
    typing.addToWeek(h.db, child.id, '2025-12-22', { strokes: 80, deleted: 8, activeMs: 90_000, messages: 6 });
    typing.addToWeek(h.db, child.id, '2026-06-08', { strokes: 200, activeMs: 120_000, messages: 9, soft: 12 });
    // The picture of the keyboard is about now: four weeks, this one included.
    typing.addKeys(h.db, child.id, '2026-05-18', [{ code: 'KeyQ', char: 'q', count: 9, ms: 900, timed: 9, undone: 0 }]);
    typing.addKeys(h.db, child.id, '2026-05-25', [{ code: 'KeyA', char: 'a', count: 2, ms: 500, timed: 2, undone: 1 }]);
    for (const text of ['Hallo du', 'Hast du Zeit?', 'Hier bin ich!']) {
      record(h.db, child, session, typed(text), WEDNESDAY);
    }

    const { weeks, keys, milestones } = (await report(child.id, parent)).typing;
    expect(weeks.map((week) => week.week)).toEqual(['2025-12-22', '2026-06-08', '2026-06-15']);
    expect(weeks[0]).toEqual({
      week: '2025-12-22',
      strokes: 80,
      deleted: 8,
      activeMs: 90_000,
      messages: 6,
      soft: 0,
      targetChars: 0,
      targetErrors: 0,
    });
    expect(weeks[1]).toMatchObject({ strokes: 200, soft: 12 });
    expect(weeks[2]).toMatchObject({ strokes: 34, messages: 3 });
    expect(keys.find((key) => key.code === 'KeyQ')).toBeUndefined();
    expect(keys.find((key) => key.code === 'KeyA' && key.char === 'a')).toMatchObject({ count: 4, undone: 1 });
    expect(keys.find((key) => key.char === 'H')).toMatchObject({ code: 'KeyH', count: 3 });
    // German has letters of its own, so the child has four milestones ahead. Capitals came with the third message.
    expect(milestones).toEqual([
      { kind: 'capitals', reachedAt: WEDNESDAY },
      { kind: 'punctuation', reachedAt: null },
      { kind: 'special', reachedAt: null },
      { kind: 'digits', reachedAt: null },
    ]);
  });

  it('lists the visits, newest first, with their line and the games finished in them', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild();
    const sibling = h.addChild({ nickname: 'Robin' }).child;
    const parent = h.signIn(h.parentId);
    const monday = visit(child.id, at(15, 16), at(15, 16, 30), 'It was about a dog and an invented cake.');
    visit(child.id, at(16, 17), at(16, 17, 2));
    visit(child.id, WEDNESDAY - MINUTE, null);
    finished(child.id, monday, 'letter-hunt', 3, at(15, 16, 10));
    finished(child.id, monday, 'naming', 1, at(15, 16, 20));
    // A game that was only offered is not one the child finished.
    questRuns.createRun(h.db, {
      childId: child.id,
      sessionId: monday,
      quest: 'what-if',
      host: 'bolle',
      params: {},
      now: at(15, 16, 25),
    });
    finished(
      sibling.id,
      visit(sibling.id, at(15, 9), at(15, 9, 30), 'It was about football.'),
      'naming',
      2,
      at(15, 9, 5),
    );

    expect((await report(child.id, parent, 'de')).visits).toEqual([
      { startedAt: WEDNESDAY - MINUTE, endedAt: null, line: null, games: [] },
      { startedAt: at(16, 17), endedAt: at(16, 17, 2), line: null, games: [] },
      {
        startedAt: at(15, 16),
        endedAt: at(15, 16, 30),
        line: 'It was about a dog and an invented cake.',
        games: [
          { name: 'Buchstabenjagd', stars: 3 },
          { name: 'Taufe', stars: 1 },
        ],
      },
    ]);
    // A language the game has no text in reads the English name.
    expect((await report(child.id, parent, 'fr')).visits[2]?.games.map((game) => game.name)).toEqual([
      'Letter hunt',
      'Naming',
    ]);
  });
});

describe('the notes about worries in the parent area', () => {
  const PARAPHRASE = 'The child is hit by older children at school.';

  /** One note of each kind section 10.3 tells apart, each with the message it was written for. */
  function worries(childId: string) {
    const session = visit(childId, at(16, 15), at(16, 15, 30));
    const note = (
      minute: number,
      level: 'mild' | 'serious',
      topic: 'friends' | 'bullying' | 'family',
      text: string,
      more: { homeRelated?: boolean; paraphrase?: string | null } = {},
    ) =>
      memories.addFlag(h.db, {
        childId,
        at: at(16, 15, minute),
        level,
        topic,
        homeRelated: more.homeRelated ?? false,
        paraphrase: more.paraphrase ?? null,
        messageId: wrote(childId, session, text, at(16, 15, minute)),
      });
    return {
      session,
      mild: note(1, 'mild', 'friends', 'Ich habe mich mit Tom gestritten'),
      serious: note(2, 'serious', 'bullying', 'In der Schule hauen mich die Großen', { paraphrase: PARAPHRASE }),
      // No paraphrase is ever stored for the home. This one stands in for a database that holds one anyway.
      home: note(3, 'serious', 'family', 'Zu Hause ist es schlimm', { homeRelated: true, paraphrase: 'Never shown.' }),
    };
  }

  it('show date and topic, and the one sentence of the model only for a serious note away from home', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild();
    const parent = h.signIn(h.parentId);
    const ids = worries(child.id);
    expect((await report(child.id, parent)).flags).toEqual([
      {
        id: ids.home,
        at: at(16, 15, 3),
        level: 'serious',
        topic: 'family',
        homeRelated: true,
        paraphrase: null,
        verbatim: null,
        seen: false,
      },
      {
        id: ids.serious,
        at: at(16, 15, 2),
        level: 'serious',
        topic: 'bullying',
        homeRelated: false,
        paraphrase: PARAPHRASE,
        verbatim: null,
        seen: false,
      },
      {
        id: ids.mild,
        at: at(16, 15, 1),
        level: 'mild',
        topic: 'friends',
        homeRelated: false,
        paraphrase: null,
        verbatim: null,
        seen: false,
      },
    ]);
  });

  it('show what the child wrote only when the parents switched that on, and never for the home', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild();
    const parent = h.signIn(h.parentId);
    const ids = worries(child.id);
    // A note that points at a line of a character, as no room writes it, shows no wording either.
    const stray = memories.addFlag(h.db, {
      childId: child.id,
      at: at(16, 15, 4),
      level: 'serious',
      topic: 'fear',
      homeRelated: false,
      paraphrase: null,
      messageId: wrote(child.id, ids.session, 'Das tut mir leid.', at(16, 15, 4), 'mimi'),
    });
    expect((await overview(parent)).verbatimOnSerious).toBe(false);

    expect((await verbatim(parent, true)).statusCode).toBe(200);
    expect((await overview(parent)).verbatimOnSerious).toBe(true);
    const shown = new Map((await report(child.id, parent)).flags.map((flag) => [flag.id, flag.verbatim]));
    expect(shown.get(ids.serious)).toBe('In der Schule hauen mich die Großen');
    expect(shown.get(ids.mild)).toBeNull();
    expect(shown.get(ids.home)).toBeNull();
    expect(shown.get(stray)).toBeNull();

    // The wording goes when its retention ends. The note and its sentence stay for their own time.
    rooms.purgeVerbatim(h.db, WEDNESDAY + rooms.VERBATIM_RETENTION);
    const later = (await report(child.id, parent)).flags.find((flag) => flag.id === ids.serious);
    expect(later).toMatchObject({ paraphrase: PARAPHRASE, verbatim: null });

    expect((await verbatim(parent, false)).statusCode).toBe(200);
    expect((await overview(parent)).verbatimOnSerious).toBe(false);
  });

  it('log each change of the switch with the account, and nothing when it stays as it is', async () => {
    h = await harness({ start: WEDNESDAY });
    const parent = h.signIn(h.parentId);
    await verbatim(parent, false);
    await verbatim(parent, true);
    await verbatim(parent, true);
    h.clock.now += MINUTE;
    await verbatim(parent, false);
    expect((await overview(parent)).actions).toEqual([
      { at: WEDNESDAY + MINUTE, parentName: 'Alex', action: 'verbatim-off', subject: '' },
      { at: WEDNESDAY, parentName: 'Alex', action: 'verbatim-on', subject: '' },
    ]);
  });

  it('stay in the list once a parent has seen them, and no longer count as open', async () => {
    h = await harness({ start: WEDNESDAY });
    const { child } = h.addChild();
    const sibling = h.addChild({ nickname: 'Robin' }).child;
    const parent = h.signIn(h.parentId);
    worries(child.id);
    worries(sibling.id);

    expect(
      (await h.request('POST', `/api/parent/children/${child.id}/flags/seen`, { cookie: parent })).statusCode,
    ).toBe(200);
    const mine = await report(child.id, parent);
    expect(mine.summary).toMatchObject({ openFlags: 0, openSerious: 0 });
    expect(mine.flags.map((flag) => flag.seen)).toEqual([true, true, true]);
    expect((await report(sibling.id, parent)).summary).toMatchObject({ openFlags: 3, openSerious: 2 });

    // A worry that comes up afterwards is open again.
    h.clock.now += DAY;
    memories.addFlag(h.db, {
      childId: child.id,
      at: h.clock.now,
      level: 'mild',
      topic: 'school',
      homeRelated: false,
      paraphrase: null,
    });
    // The parent area has closed itself in the meantime, so the parent signs in again.
    const next = await report(child.id, h.signIn(h.parentId));
    expect(next.summary).toMatchObject({ openFlags: 1, openSerious: 0 });
    expect(next.flags.map((flag) => flag.seen)).toEqual([false, true, true, true]);
  });
});
