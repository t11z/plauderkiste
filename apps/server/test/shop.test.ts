import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DECOR_SPOTS, WEAR_SLOTS } from '@plauderkiste/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Content, loadContent, thingOf } from '../src/content.ts';
import { type Db, migrate, openDb } from '../src/db.ts';
import { boughtBackdrops, buy, shopView, starsLeft, use } from '../src/engine/shop.ts';
import { loadStage, stageView } from '../src/engine/stage.ts';
import * as memories from '../src/memory-store.ts';
import * as questRuns from '../src/quest-store.ts';
import * as rooms from '../src/room-store.ts';
import * as shop from '../src/shop-store.ts';
import * as store from '../src/store.ts';
import { CONTENT_DIR, kim } from './helpers.ts';

const content = loadContent(CONTENT_DIR);
const NOW = new Date(2026, 0, 5, 15).getTime();
const ART = resolve(import.meta.dirname, '../../web/src/room/art/things');

let db: Db;
let childId: string;
let runs = 0;

beforeEach(() => {
  db = openDb(':memory:');
  migrate(db);
  childId = store.createChild(db, kim, NOW).id;
  runs = 0;
});
afterEach(() => db.close());

/** Gives a child stars the way it earns them: as completed quests of one to three stars each. */
function earn(stars: number, child = childId): void {
  for (let left = stars; left > 0; left -= 3) {
    runs += 1;
    const run = questRuns.createRun(db, {
      childId: child,
      sessionId: `session-${runs}`,
      quest: 'naming',
      host: 'bolle',
      params: {},
      now: NOW,
    });
    questRuns.saveRun(db, { ...run, state: 'completed', stars: Math.min(left, 3), endedAt: NOW });
  }
}

const view = () => shopView(db, content, childId, 'de');

describe('the catalogue of the star shop', () => {
  const things = [...content.things.values()];

  it('ships thirty things: decoration, accessories and stickers', () => {
    const count = (kind: string) => things.filter((thing) => thing.kind === kind).length;
    expect(things).toHaveLength(30);
    expect({ decoration: count('decoration'), accessory: count('accessory'), sticker: count('sticker') }).toEqual({
      decoration: 10,
      accessory: 8,
      sticker: 12,
    });
  });

  it('has something for every spot of a place and for every place a character wears things', () => {
    for (const spot of DECOR_SPOTS) {
      expect(things.some((thing) => thing.kind === 'decoration' && thing.spot === spot)).toBe(true);
    }
    for (const slot of WEAR_SLOTS) {
      expect(things.some((thing) => thing.kind === 'accessory' && thing.slot === slot)).toBe(true);
    }
  });

  it('names every thing in English and German and asks between one and ten stars', () => {
    for (const thing of things) {
      expect(thing.names.en, thing.id).toBeTruthy();
      expect(thing.names.de, thing.id).toBeTruthy();
      expect(thing.price, thing.id).toBeGreaterThanOrEqual(1);
      expect(thing.price, thing.id).toBeLessThanOrEqual(10);
    }
    // The first star a child earns already buys something.
    expect(Math.min(...things.map((thing) => thing.price))).toBe(1);
  });

  it('has a drawing in the child view for every thing', () => {
    for (const thing of things) expect(existsSync(join(ART, `${thing.id}.svg`)), thing.id).toBe(true);
  });

  it('finds its spots in the drawing of every place, a jar for the stars there, and its slots on every character', () => {
    // The child view puts a thing into an empty group that the artwork keeps for it. A drawing that
    // lost such a group would show nothing, and no other test would notice.
    const art = resolve(ART, '..');
    const places = readdirSync(join(art, 'places'));
    expect(places.length).toBeGreaterThan(0);
    for (const place of places) {
      const back = readFileSync(join(art, 'places', place, 'back.svg'), 'utf8');
      for (const spot of DECOR_SPOTS) {
        expect(back, `${place}: ${spot}`).toContain(`<g class="thing-at" data-at="${spot}"`);
      }
      expect(back, `${place}: jar`).toContain('<g class="jar-stars"');
    }
    const rigs = readdirSync(art).filter((file) => file.endsWith('.svg') && file !== 'defs.svg');
    expect(rigs.length).toBeGreaterThan(0);
    for (const rig of rigs) {
      const drawing = readFileSync(join(art, rig), 'utf8');
      for (const slot of WEAR_SLOTS) {
        expect(drawing, `${rig}: ${slot}`).toContain(`<g class="wear-at" data-at="${slot}"`);
      }
    }
  });

  it('hands the child view the name in the play language, and the English one where there is no other', () => {
    const lantern = content.things.get('paper-lantern');
    if (!lantern) throw new Error('The paper lantern is missing.');
    expect(thingOf(lantern, 'de')).toEqual({
      id: 'paper-lantern',
      name: 'Lampion',
      price: 6,
      kind: 'decoration',
      spot: 'hang',
    });
    expect(thingOf(lantern, 'tr').name).toBe('Paper lantern');
    const crown = content.things.get('crown');
    expect(crown && thingOf(crown, 'en')).toEqual({
      id: 'crown',
      name: 'Crown',
      price: 8,
      kind: 'accessory',
      slot: 'top',
    });
    const pretzel = content.things.get('pretzel');
    expect(pretzel && thingOf(pretzel, 'de')).toEqual({ id: 'pretzel', name: 'Brezel', price: 1, kind: 'sticker' });
  });

  describe('in a folder of its own', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'plauderkiste-shop-'));
      cpSync(CONTENT_DIR, dir, { recursive: true });
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));
    const write = (things: unknown[]) => writeFileSync(join(dir, 'shop.json'), JSON.stringify({ things }));
    const sticker = { id: 'pretzel', kind: 'sticker', price: 1, names: { en: 'Pretzel' } };

    it('is complete without a shop: stars are then collected and buy nothing', () => {
      rmSync(join(dir, 'shop.json'));
      expect(loadContent(dir).things.size).toBe(0);
    });

    it('refuses a thing that is named twice, has no English name, costs nothing or has no spot', () => {
      write([sticker, sticker]);
      expect(() => loadContent(dir)).toThrow('names "pretzel" twice');
      write([{ ...sticker, names: { de: 'Brezel' } }]);
      expect(() => loadContent(dir)).toThrow('has no English name');
      write([{ ...sticker, price: 0 }]);
      expect(() => loadContent(dir)).toThrow('is not valid');
      write([{ ...sticker, kind: 'decoration' }]);
      expect(() => loadContent(dir)).toThrow('is not valid');
      write([{ ...sticker, kind: 'accessory', slot: 'tail' }]);
      expect(() => loadContent(dir)).toThrow('is not valid');
    });

    it('refuses a character whose identifier is the word for the room', () => {
      const card = JSON.parse(JSON.stringify(content.personas.get('mimi')));
      writeFileSync(join(dir, 'personas', 'room.json'), JSON.stringify({ ...card, id: 'room', number: 90 }));
      expect(() => loadContent(dir)).toThrow('No persona card can be called "room"');
    });
  });
});

describe('stars to spend', () => {
  it('are what the quests brought, minus what was paid', () => {
    expect(starsLeft(db, childId)).toBe(0);
    earn(7);
    expect(starsLeft(db, childId)).toBe(7);
    expect(buy(db, content, childId, 'thing', 'pretzel', NOW)).toBe('bought');
    expect(buy(db, content, childId, 'thing', 'bow-tie', NOW + 1)).toBe('bought');
    expect(starsLeft(db, childId)).toBe(1);
    expect(shop.spentStars(db, childId)).toBe(6);
    // What the quests brought is untouched: the child's own yardstick does not move by shopping.
    expect(questRuns.totalStars(db, childId)).toBe(7);
  });

  it('buy nothing that costs more than there is, nothing twice and nothing that is not on offer', () => {
    earn(5);
    expect(buy(db, content, childId, 'thing', 'crown', NOW)).toBe('too-few-stars');
    expect(buy(db, content, childId, 'thing', 'moon-rock', NOW)).toBe('unknown');
    expect(buy(db, content, childId, 'thing', 'party-hat', NOW)).toBe('bought');
    earn(5);
    expect(buy(db, content, childId, 'thing', 'party-hat', NOW)).toBe('owned');
    expect(starsLeft(db, childId)).toBe(5);
    expect(shop.listUnlocks(db, childId)).toEqual([
      { kind: 'thing', ref: 'party-hat', price: 5, boughtAt: NOW, usedBy: null },
    ]);
  });

  it('keep the price that was paid when the catalogue changes later', () => {
    earn(9);
    buy(db, content, childId, 'thing', 'kite', NOW);
    const kite = content.things.get('kite');
    if (!kite) throw new Error('The kite is missing.');
    const dearer: Content = { ...content, things: new Map([...content.things, ['kite', { ...kite, price: 9 }]]) };
    expect(starsLeft(db, childId)).toBe(3);
    expect(shopView(db, dearer, childId, 'de').owned).toEqual(['kite']);
    // A thing that is no longer shipped is not shown, and the stars paid for it stay paid.
    const without: Content = { ...content, things: new Map([...content.things].filter(([id]) => id !== 'kite')) };
    expect(shopView(db, without, childId, 'de')).toMatchObject({ owned: [], placed: [] });
    expect(starsLeft(db, childId)).toBe(3);
  });

  it('belong to one child', () => {
    const other = store.createChild(db, { ...kim, nickname: 'Sam' }, NOW).id;
    earn(3);
    earn(2, other);
    buy(db, content, childId, 'thing', 'apple', NOW);
    expect(starsLeft(db, childId)).toBe(2);
    expect(starsLeft(db, other)).toBe(2);
    expect(shopView(db, content, other, 'de').owned).toEqual([]);
  });
});

describe('what the child bought', () => {
  it('is shown with the whole catalogue in the play language', () => {
    earn(6);
    buy(db, content, childId, 'thing', 'sun', NOW);
    const seen = view();
    expect(seen.things).toHaveLength(30);
    expect(seen.things[0]).toEqual({ id: 'kite', name: 'Drachen', price: 6, kind: 'decoration', spot: 'sky' });
    expect(seen).toMatchObject({ owned: ['sun'], placed: [], worn: {} });
  });

  it('goes out into the room at once if it is decoration, and takes the spot of what was there', () => {
    earn(30);
    expect(buy(db, content, childId, 'thing', 'paper-lantern', NOW)).toBe('bought');
    expect(view().placed).toEqual(['paper-lantern']);
    buy(db, content, childId, 'thing', 'butterfly', NOW + 1);
    expect(view().placed).toEqual(['paper-lantern', 'butterfly']);
    // The lantern and the mobile hang in the same spot: the newer one is out, the lantern is kept.
    buy(db, content, childId, 'thing', 'star-mobile', NOW + 2);
    expect(view()).toMatchObject({
      owned: ['paper-lantern', 'butterfly', 'star-mobile'],
      placed: ['butterfly', 'star-mobile'],
    });
  });

  it('can be put away and brought out again', () => {
    earn(30);
    buy(db, content, childId, 'thing', 'paper-lantern', NOW);
    buy(db, content, childId, 'thing', 'star-mobile', NOW + 1);
    expect(use(db, content, childId, 'paper-lantern', 'room')).toBe(true);
    expect(view().placed).toEqual(['paper-lantern']);
    expect(use(db, content, childId, 'paper-lantern', null)).toBe(true);
    expect(view().placed).toEqual([]);
    expect(view().owned).toEqual(['paper-lantern', 'star-mobile']);
  });

  it('is worn by one character at a time if it is an accessory, and a character wears one thing', () => {
    earn(30);
    buy(db, content, childId, 'thing', 'party-hat', NOW);
    buy(db, content, childId, 'thing', 'bow-tie', NOW + 1);
    // Nobody has it on until the child says who.
    expect(view().worn).toEqual({});
    expect(use(db, content, childId, 'party-hat', 'bolle')).toBe(true);
    expect(use(db, content, childId, 'bow-tie', 'mimi')).toBe(true);
    expect(view().worn).toEqual({ bolle: 'party-hat', mimi: 'bow-tie' });
    // The hat moves on to Mimi: Bolle has nothing on, and Mimi's bow tie is put away.
    expect(use(db, content, childId, 'party-hat', 'mimi')).toBe(true);
    expect(view().worn).toEqual({ mimi: 'party-hat' });
    expect(use(db, content, childId, 'party-hat', null)).toBe(true);
    expect(view().worn).toEqual({});
    expect(view().owned).toEqual(['party-hat', 'bow-tie']);
  });

  it('cannot go where it does not belong', () => {
    earn(30);
    buy(db, content, childId, 'thing', 'kite', NOW);
    buy(db, content, childId, 'thing', 'crown', NOW + 1);
    buy(db, content, childId, 'thing', 'rocket', NOW + 2);
    expect(use(db, content, childId, 'kite', 'bolle')).toBe(false);
    expect(use(db, content, childId, 'crown', 'room')).toBe(false);
    expect(use(db, content, childId, 'crown', 'nobody')).toBe(false);
    expect(use(db, content, childId, 'rocket', 'room')).toBe(false);
    expect(use(db, content, childId, 'rocket', null)).toBe(false);
    // What the child does not own cannot be used at all.
    expect(use(db, content, childId, 'bow-tie', 'bolle')).toBe(false);
    expect(use(db, content, childId, 'moon-rock', 'room')).toBe(false);
    expect(view()).toMatchObject({ placed: ['kite'], worn: {} });
  });

  it('stays when the characters forget, and goes with the profile', () => {
    earn(9);
    buy(db, content, childId, 'thing', 'kite', NOW);
    memories.resetMemory(db, childId, NOW + 1);
    expect(view().placed).toEqual(['kite']);
    expect(starsLeft(db, childId)).toBe(3);
    store.deleteChild(db, childId);
    expect(db.prepare('SELECT COUNT(*) AS rows FROM unlocks').get()).toEqual({ rows: 0 });
  });
});

describe('a place that costs stars', () => {
  const bakery = content.backdrops.get('bakery');
  if (!bakery) throw new Error('The bakery is missing.');
  const priced: Content = {
    ...content,
    backdrops: new Map([...content.backdrops, ['garden', { ...bakery, id: 'garden', number: 8, price: 40 }]]),
  };
  const board = () => stageView(priced, loadStage(db, priced, childId), 'de', true).board;
  const garden = () => board()?.places.find((place) => place.id === 'garden');

  it('is shut until the child has the stars and opens it', () => {
    earn(39);
    expect(garden()).toMatchObject({ price: 40, open: false });
    expect(buy(db, priced, childId, 'place', 'garden', NOW)).toBe('too-few-stars');
    earn(1);
    expect(buy(db, priced, childId, 'place', 'garden', NOW)).toBe('bought');
    expect(starsLeft(db, childId)).toBe(0);
    expect(boughtBackdrops(db, childId)).toEqual(new Set(['garden']));
    expect(garden()).toMatchObject({ price: 40, open: true });
    expect(shop.listUnlocks(db, childId)).toEqual([
      { kind: 'backdrop', ref: 'garden', price: 40, boughtAt: NOW, usedBy: null },
    ]);
  });

  it('is where the room plays once it is opened and chosen', () => {
    rooms.saveRoomChoice(db, childId, 'garden', ['bolle', 'pixel', 'mimi']);
    expect(loadStage(db, priced, childId).backdrop.id).toBe('box-room');
    earn(40);
    buy(db, priced, childId, 'place', 'garden', NOW);
    expect(loadStage(db, priced, childId).backdrop.id).toBe('garden');
  });

  it('cannot be opened twice, and a free place or an unknown one cannot be bought', () => {
    earn(90);
    expect(buy(db, priced, childId, 'place', 'garden', NOW)).toBe('bought');
    expect(buy(db, priced, childId, 'place', 'garden', NOW)).toBe('owned');
    expect(buy(db, priced, childId, 'place', 'bakery', NOW)).toBe('unknown');
    expect(buy(db, priced, childId, 'place', 'moon-base', NOW)).toBe('unknown');
    expect(starsLeft(db, childId)).toBe(50);
    // A thing and a place may share an identifier without getting in each other's way.
    expect(buy(db, priced, childId, 'thing', 'garden', NOW)).toBe('unknown');
  });
});
