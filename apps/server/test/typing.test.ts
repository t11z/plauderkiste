import type { KeySum, TypingSums } from '@plauderkiste/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Db, migrate, openDb } from '../src/db.ts';
import {
  ENOUGH_STROKES,
  MILESTONE_MESSAGES,
  milestonesOf,
  plausible,
  record,
  recordTarget,
  weakLetters,
  weaknesses,
  weekOf,
} from '../src/engine/typing.ts';
import * as rooms from '../src/room-store.ts';
import * as store from '../src/store.ts';
import * as typing from '../src/typing-store.ts';
import { kim, typed } from './helpers.ts';

const DAY = 24 * 60 * 60_000;
/** A Monday afternoon by the clock of the machine, so that the tests hold in every time zone. */
const MONDAY = new Date(2026, 0, 5, 15).getTime();

let db: Db;
let child: ReturnType<typeof store.createChild>;
let sessionId: string;

beforeEach(() => {
  db = openDb(':memory:');
  migrate(db);
  child = store.createChild(db, kim, MONDAY);
  sessionId = rooms.startPlaySession(db, child.id, MONDAY);
});
afterEach(() => db.close());

const say = (text: string, now = MONDAY, options: Parameters<typeof typed>[1] = {}) =>
  record(db, child, sessionId, typed(text, options), now);
const week = (now = MONDAY) => typing.weeksSince(db, child.id, weekOf(now)).at(0);

describe('a week', () => {
  it('begins on its Monday, by the clock of the household', () => {
    expect(weekOf(MONDAY)).toBe('2026-01-05');
    expect(weekOf(MONDAY + 6 * DAY)).toBe('2026-01-05');
    expect(weekOf(MONDAY + 7 * DAY)).toBe('2026-01-12');
    expect(weekOf(new Date(2026, 0, 4, 23, 59).getTime())).toBe('2025-12-29');
  });
});

describe('sums from the browser', () => {
  it('are taken when they add up', () => {
    expect(plausible(typed('Hallo, ich bin da!'))).toBe(true);
    expect(plausible({ strokes: 0, deleted: 0, activeMs: 0, soft: 0, keys: [] })).toBe(true);
  });

  it('are dropped when they cannot have come from the meter', () => {
    const good = typed('hallo');
    const first = good.keys[0] as KeySum;
    const withKey = (change: Partial<KeySum>): TypingSums => ({
      ...good,
      keys: [{ ...first, ...change }, ...good.keys.slice(1)],
    });
    expect(plausible({ ...good, strokes: good.strokes + 1 })).toBe(false);
    expect(plausible({ ...good, activeMs: 60 * 60_000 })).toBe(false);
    expect(plausible(withKey({ undone: 5 }))).toBe(false);
    expect(plausible(withKey({ timed: 5 }))).toBe(false);
    expect(plausible(withKey({ timed: 1, ms: 60_000 }))).toBe(false);
    expect(plausible(withKey({ char: 'ab' }))).toBe(false);
    expect(plausible(withKey({ char: '\n' }))).toBe(false);
    expect(plausible({ ...good, keys: [...good.keys, first] })).toBe(false);
  });

  it('leave nothing behind when they are dropped', () => {
    record(db, child, sessionId, { ...typed('hallo'), strokes: 99 }, MONDAY);
    expect(week()).toBeUndefined();
    expect(typing.keysSince(db, child.id, weekOf(MONDAY))).toEqual([]);
  });
});

describe('what is kept of a message', () => {
  it('is added to the sums of the week, of each key and of the session', () => {
    say('hallo');
    say('ich bin da');
    expect(week()).toMatchObject({ strokes: 15, messages: 2, activeMs: 13 * 300, deleted: 0, soft: 0 });
    const keys = typing.keysSince(db, child.id, weekOf(MONDAY));
    expect(keys.find((key) => key.char === 'a')).toMatchObject({ code: 'KeyA', count: 2, timed: 2, ms: 600 });
    expect(keys.find((key) => key.char === 'l')).toMatchObject({ count: 2 });
    expect(typing.sessionTyping(db, sessionId)).toEqual({ strokes: 15, deleted: 0, activeMs: 13 * 300 });
  });

  it('holds no text and no order: the same letters in another order leave the same rows', () => {
    say('lager');
    const one = typing.keysSince(db, child.id, weekOf(MONDAY)).map((key) => `${key.char}${key.count}`);
    db.exec('DELETE FROM key_stats');
    say('regal');
    const other = typing.keysSince(db, child.id, weekOf(MONDAY)).map((key) => `${key.char}${key.count}`);
    expect(other).toEqual(one);
    const tables = ['typing_weeks', 'key_stats', 'typing_milestones'].map((table) =>
      JSON.stringify(db.prepare(`SELECT * FROM ${table}`).all()),
    );
    expect(tables.join()).not.toMatch(/lager|regal/);
  });

  it('starts a new row with a new week', () => {
    say('hallo');
    say('hallo du', MONDAY + 7 * DAY);
    expect(typing.weeksSince(db, child.id, weekOf(MONDAY)).map((row) => [row.week, row.strokes])).toEqual([
      ['2026-01-05', 5],
      ['2026-01-12', 8],
    ]);
  });

  it('notes typing on glass and counts none of it', () => {
    record(db, child, sessionId, { strokes: 0, deleted: 0, activeMs: 0, soft: 12, keys: [] }, MONDAY);
    expect(week()).toMatchObject({ strokes: 0, messages: 0, soft: 12 });
    expect(typing.sessionTyping(db, sessionId).strokes).toBe(0);
  });

  it('goes with the profile', () => {
    say('Hallo 1!');
    store.deleteChild(db, child.id);
    for (const table of ['typing_weeks', 'key_stats', 'typing_milestones']) {
      expect(db.prepare(`SELECT COUNT(*) AS rows FROM ${table}`).get()).toEqual({ rows: 0 });
    }
  });
});

describe('milestones', () => {
  const reached = () =>
    typing
      .milestones(db, child.id)
      .filter((milestone) => milestone.reachedAt !== null)
      .map((milestone) => milestone.kind)
      .sort();

  it('are reached when a kind of character was used in enough messages', () => {
    expect(MILESTONE_MESSAGES).toBe(3);
    say('Hallo');
    say('Ich bin da');
    expect(reached()).toEqual([]);
    say('Das ist toll', MONDAY + DAY);
    expect(reached()).toEqual(['capitals']);
    expect(typing.milestones(db, child.id).find((milestone) => milestone.kind === 'capitals')?.reachedAt).toBe(
      MONDAY + DAY,
    );
  });

  it('count messages and not characters: one message full of digits is one', () => {
    say('1234567890');
    expect(reached()).toEqual([]);
    say('ich bin 7');
    say('und du 8?');
    expect(reached()).toEqual(['digits']);
  });

  it('are reached once and keep their day', () => {
    for (const text of ['a.', 'b!', 'c?']) say(text);
    say('d,', MONDAY + 3 * DAY);
    expect(typing.milestones(db, child.id).find((milestone) => milestone.kind === 'punctuation')).toEqual({
      kind: 'punctuation',
      messages: 4,
      reachedAt: MONDAY,
    });
  });

  it('do not count a character that was only typed and taken back', () => {
    const sums = typed('haX');
    const capital = sums.keys.find((key) => key.char === 'X') as KeySum;
    capital.undone = 1;
    for (let message = 0; message < 3; message += 1) record(db, child, sessionId, { ...sums, deleted: 1 }, MONDAY);
    expect(typing.milestones(db, child.id)).toEqual([]);
  });

  it('know the special letters of the play language, and none for English', () => {
    for (const text of ['schön', 'grün', 'groß']) say(text);
    expect(reached()).toEqual(['special']);
    expect(milestonesOf('de')).toContain('special');
    expect(milestonesOf('en')).not.toContain('special');

    const english = store.createChild(db, { ...kim, nickname: 'Sam', language: 'en' }, MONDAY);
    for (const text of ['schön', 'grün', 'groß']) record(db, english, sessionId, typed(text), MONDAY);
    expect(typing.milestones(db, english.id)).toEqual([]);
  });
});

describe('words whose text is known', () => {
  it('add up to an accuracy that needs no guess at what the child meant', () => {
    recordTarget(db, child.id, 20, 2, MONDAY);
    recordTarget(db, child.id, 30, 0, MONDAY);
    expect(week()).toMatchObject({ targetChars: 50, targetErrors: 2, strokes: 0, messages: 0 });
  });

  it('never count more errors than there were characters', () => {
    recordTarget(db, child.id, 10, 40, MONDAY);
    expect(week()).toMatchObject({ targetChars: 10, targetErrors: 10 });
  });
});

describe('where a child could use practice', () => {
  const filler = 'der hund lief um das haus und fand einen ball im gras ';

  it('is not said while there is little to go by', () => {
    say('hallo');
    expect(weaknesses(db, child, MONDAY)).toEqual({ trains: new Set(), letters: [] });
  });

  it('names capitals, punctuation and digits for a child that goes around them', () => {
    for (let message = 0; message < 8; message += 1) say(filler);
    expect(week()?.strokes).toBeGreaterThanOrEqual(ENOUGH_STROKES);
    expect([...weaknesses(db, child, MONDAY).trains].sort()).toEqual(['capitals', 'number-row', 'punctuation']);
  });

  it('names nothing for a child that uses all of it', () => {
    for (let message = 0; message < 8; message += 1) say('Der Hund lief 2 Mal um das Haus. Er fand 1 Ball im Gras!');
    expect(weaknesses(db, child, MONDAY)).toEqual({ trains: new Set(), letters: [] });
  });

  it('names volume for a child whose messages are short for its reading level', () => {
    for (let message = 0; message < 40; message += 1) say('Ja, 1 Mal.');
    expect([...weaknesses(db, child, MONDAY).trains]).toEqual(['volume']);
    // A child at the first reading level writes this much when all is well.
    const small = store.createChild(db, { ...kim, nickname: 'Mo', readingLevel: 1 }, MONDAY);
    for (let message = 0; message < 20; message += 1) record(db, small, sessionId, typed('Ja, 1 Mal im Gras.'), MONDAY);
    expect(weaknesses(db, small, MONDAY).trains.has('volume')).toBe(false);
  });

  it('names the letters a child is slower on than on its others, the slowest first', () => {
    const text = 'Der Hund lief 2 Mal um das Haus. Er fand 1 Ball im Gras!';
    for (let message = 0; message < 8; message += 1) say(text, MONDAY, { slow: { f: 900, m: 600 } });
    const weak = weaknesses(db, child, MONDAY);
    expect(weak.letters).toEqual(['f', 'm']);
    // Some letter is always the slowest: that picks the letter of a letter game and raises no game.
    expect([...weak.trains]).toEqual([]);
  });

  it('names a letter that is taken back much more often than the others', () => {
    const keys = typed('abcdefgh'.repeat(10)).keys.map((key) => (key.char === 'c' ? { ...key, undone: 5 } : key));
    expect(weakLetters(keys, 'en')).toEqual(['c']);
  });

  it('names no letter that was hardly typed', () => {
    const keys = typed(`${'abcdefgh'.repeat(10)}q`).keys.map((key) => (key.char === 'q' ? { ...key, ms: 3000 } : key));
    expect(weakLetters(keys, 'en')).toEqual([]);
  });

  it('counts a capital for its small letter as the play language pairs them', () => {
    // On a Turkish keyboard the capital of ı is I, and the capital of i is İ.
    const slow = (code: string, char: string): KeySum => ({ code, char, count: 10, ms: 9000, timed: 10, undone: 0 });
    const keys = [...typed('abcdefgh'.repeat(10)).keys, slow('KeyI', 'I'), slow('Quote', 'İ')];
    expect(weakLetters(keys, 'tr').sort()).toEqual(['i', 'ı']);
    expect(weakLetters([...typed('abcdefgh'.repeat(10)).keys, slow('KeyI', 'I')], 'en')).toEqual(['i']);
  });

  it('looks at the newest four weeks and lets go of what is older', () => {
    for (let message = 0; message < 8; message += 1) say(filler);
    expect(weaknesses(db, child, MONDAY + 21 * DAY).trains.size).toBeGreaterThan(0);
    expect(weaknesses(db, child, MONDAY + 28 * DAY)).toEqual({ trains: new Set(), letters: [] });
  });
});
