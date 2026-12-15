import { describe, expect, it } from 'vitest';
import { type Backdrop, type Content, loadContent } from '../src/content.ts';
import { migrate, openDb } from '../src/db.ts';
import {
  allowedCharacters,
  castAllowed,
  drawOccasion,
  exclusionsAllowed,
  hostOf,
  isAfterDusk,
  loadStage,
  resolveBackdrop,
  resolveCast,
  stageView,
} from '../src/engine/stage.ts';
import * as rooms from '../src/room-store.ts';
import * as store from '../src/store.ts';
import { CONTENT_DIR, kim } from './helpers.ts';

const content = loadContent(CONTENT_DIR);
const place = (id: string): Backdrop => {
  const backdrop = content.backdrops.get(id);
  if (!backdrop) throw new Error(`No backdrop "${id}".`);
  return backdrop;
};

const NOON = new Date(2026, 0, 5, 12).getTime();
const NIGHT = new Date(2026, 0, 5, 20).getTime();

describe('the backdrops', () => {
  it('are the four free places of the first step, with the box room first', () => {
    expect([...content.backdrops.keys()]).toEqual(['box-room', 'bakery', 'tree-house', 'cutter']);
    expect(content.starterBackdrop).toBe('box-room');
    for (const backdrop of content.backdrops.values()) {
      expect(backdrop.price, backdrop.id).toBe(0);
      expect(Object.keys(backdrop.names).sort(), backdrop.id).toEqual(['de', 'en']);
    }
  });

  it('bring about twenty occasions each, short enough to be one line of direction', () => {
    for (const backdrop of content.backdrops.values()) {
      expect(backdrop.occasions.length, backdrop.id).toBeGreaterThanOrEqual(20);
      for (const occasion of backdrop.occasions) {
        expect(occasion.text.length, `${backdrop.id}/${occasion.id}`).toBeLessThanOrEqual(160);
      }
      // Whatever the hour, there is always enough to draw from.
      for (const time of ['day', 'after-dusk']) {
        const fitting = backdrop.occasions.filter((occasion) => !occasion.when || occasion.when === time);
        expect(fitting.length, `${backdrop.id} ${time}`).toBeGreaterThanOrEqual(15);
      }
    }
  });

  it('give three characters of the starter cast a home, and nobody two', () => {
    expect(place('box-room').home).toEqual([]);
    expect(place('bakery').home[0]).toBe('bolle');
    expect(place('tree-house').home[0]).toBe('flora');
    expect(place('cutter').home[0]).toBe('knurr');
    const homes = [...content.backdrops.values()].flatMap((backdrop) => backdrop.home);
    expect(new Set(homes).size).toBe(homes.length);
  });
});

describe('the cast of a room', () => {
  it('is the starter cast until the child has chosen', () => {
    expect(resolveCast(content, null, [])).toEqual(['bolle', 'pixel', 'flora', 'knurr', 'mimi']);
  });

  it('keeps the order the child seated the characters in', () => {
    expect(resolveCast(content, ['mimi', 'bolle', 'knurr'], [])).toEqual(['mimi', 'bolle', 'knurr']);
  });

  it('loses whoever the parents excluded and whoever is no longer shipped', () => {
    expect(resolveCast(content, null, ['pixel'])).toEqual(['bolle', 'flora', 'knurr', 'mimi']);
    expect(resolveCast(content, ['mimi', 'ghost', 'bolle', 'knurr', 'flora'], ['knurr'])).toEqual([
      'mimi',
      'bolle',
      'flora',
    ]);
  });

  it('fills up to three with allowed characters, the starter cast first', () => {
    expect(resolveCast(content, ['mimi', 'knurr', 'flora'], ['knurr'])).toEqual(['mimi', 'flora', 'bolle']);
    expect(resolveCast(content, ['mimi', 'knurr', 'flora'], ['knurr', 'bolle'])).toEqual(['mimi', 'flora', 'pixel']);
    expect(resolveCast(content, [], [])).toEqual(['bolle', 'pixel', 'flora']);
  });

  it('never holds a character twice or more than seven', () => {
    expect(resolveCast(content, ['mimi', 'mimi', 'bolle', 'bolle', 'flora'], [])).toEqual(['mimi', 'bolle', 'flora']);
    const many: Content = {
      ...content,
      personas: new Map(
        Array.from({ length: 9 }, (_, index) => [`c${index}`, { ...content.personas.get('bolle'), id: `c${index}` }]),
      ) as Content['personas'],
      starterCast: ['c0', 'c1', 'c2'],
    };
    expect(resolveCast(many, [...many.personas.keys()], [])).toHaveLength(7);
  });

  it('can be chosen by the child only from what is on offer: three to seven, nobody excluded, nobody twice', () => {
    expect(castAllowed(content, ['bolle', 'pixel', 'flora'], [])).toBe(true);
    expect(castAllowed(content, ['bolle', 'pixel'], [])).toBe(false);
    expect(castAllowed(content, ['bolle', 'pixel', 'pixel'], [])).toBe(false);
    expect(castAllowed(content, ['bolle', 'pixel', 'ghost'], [])).toBe(false);
    expect(castAllowed(content, ['bolle', 'pixel', 'flora'], ['flora'])).toBe(false);
    expect(castAllowed(content, ['bolle', 'pixel', 'flora', 'knurr', 'mimi', 'a', 'b', 'c'], [])).toBe(false);
  });

  it('lets parents exclude characters as long as three stay allowed', () => {
    expect(exclusionsAllowed(content, [])).toBe(true);
    expect(exclusionsAllowed(content, ['pixel', 'mimi'])).toBe(true);
    expect(exclusionsAllowed(content, ['pixel', 'mimi', 'bolle'])).toBe(false);
    expect(exclusionsAllowed(content, ['ghost'])).toBe(false);
    expect(exclusionsAllowed(content, ['pixel', 'pixel'])).toBe(false);
    expect(allowedCharacters(content, ['pixel', 'mimi']).map((persona) => persona.id)).toEqual([
      'bolle',
      'flora',
      'knurr',
    ]);
  });
});

describe('the place of a room', () => {
  it('is the box room until the child has chosen, and again if the chosen place is gone', () => {
    expect(resolveBackdrop(content, null).id).toBe('box-room');
    expect(resolveBackdrop(content, 'bakery').id).toBe('bakery');
    expect(resolveBackdrop(content, 'moon-base').id).toBe('box-room');
  });

  it('is a place that costs stars only once the child has opened it', () => {
    const priced: Content = {
      ...content,
      backdrops: new Map([...content.backdrops, ['garden', { ...place('bakery'), id: 'garden', price: 40 }]]),
    };
    expect(resolveBackdrop(priced, 'garden').id).toBe('box-room');
    expect(resolveBackdrop(priced, 'garden', new Set(['garden'])).id).toBe('garden');
  });

  it('has the first present character of its home list as host', () => {
    expect(hostOf(place('bakery'), ['pixel', 'bolle', 'mimi'])).toBe('bolle');
    expect(hostOf(place('bakery'), ['pixel', 'flora', 'mimi'])).toBeNull();
    expect(hostOf(place('box-room'), ['pixel', 'bolle', 'mimi'])).toBeNull();
    expect(hostOf({ ...place('bakery'), home: ['hugo', 'bolle'] }, ['bolle', 'hugo', 'mimi'])).toBe('hugo');
  });
});

describe('the draw of occasions', () => {
  const bakery = place('bakery');
  const first = () => 0;

  it('counts the evening and the night as after dusk', () => {
    expect(isAfterDusk(new Date(2026, 0, 5, 17, 59).getTime())).toBe(false);
    expect(isAfterDusk(new Date(2026, 0, 5, 18).getTime())).toBe(true);
    expect(isAfterDusk(new Date(2026, 0, 5, 5, 59).getTime())).toBe(true);
    expect(isAfterDusk(new Date(2026, 0, 5, 6).getTime())).toBe(false);
  });

  it('takes an occasion the child has never met before any it has', () => {
    expect(drawOccasion(bakery, new Map(), NOON, first)?.id).toBe('timer');
    expect(drawOccasion(bakery, new Map([['timer', 5]]), NOON, first)?.id).toBe('new-roll');
    const others = bakery.occasions.filter((occasion) => occasion.id !== 'pretzel');
    const met = new Map(others.map((occasion, index) => [occasion.id, 100 + index]));
    expect(drawOccasion(bakery, met, NOON, () => 0.99)?.id).toBe('pretzel');
  });

  it('takes the one met longest ago once the child has met them all', () => {
    const met = new Map(bakery.occasions.map((occasion, index) => [occasion.id, 1000 - index]));
    // The last one of the file has the oldest time here.
    expect(drawOccasion(bakery, met, NOON, first)?.id).toBe(bakery.occasions.at(-1)?.id);
    met.set('flour-prints', 1);
    expect(drawOccasion(bakery, met, NOON, first)?.id).toBe('flour-prints');
  });

  it('lets chance decide among those that were never met', () => {
    const drawn = new Set([0, 0.3, 0.6, 0.99].map((value) => drawOccasion(bakery, new Map(), NOON, () => value)?.id));
    expect(drawn.size).toBe(4);
  });

  it('draws only what fits the time of day', () => {
    const byDay = new Set<string>();
    const byNight = new Set<string>();
    for (let step = 0; step < 100; step++) {
      const value = step / 100;
      byDay.add(drawOccasion(bakery, new Map(), NOON, () => value)?.id ?? '');
      byNight.add(drawOccasion(bakery, new Map(), NIGHT, () => value)?.id ?? '');
    }
    expect(byDay.has('night-shift')).toBe(false);
    expect(byDay.has('sparrow')).toBe(true);
    expect(byNight.has('night-shift')).toBe(true);
    expect(byNight.has('sparrow')).toBe(false);
  });

  it('draws nothing where nothing fits', () => {
    const onlyNight = { ...bakery, occasions: bakery.occasions.filter((occasion) => occasion.when === 'after-dusk') };
    expect(drawOccasion(onlyNight, new Map(), NOON, first)).toBeNull();
  });
});

describe('what is stored per child', () => {
  const fresh = () => {
    const db = openDb(':memory:');
    migrate(db);
    return { db, child: store.createChild(db, kim, 1) };
  };

  it('starts as box room, starter cast, nobody excluded and a board nobody has opened', () => {
    const { db, child } = fresh();
    const stage = loadStage(db, content, child.id);
    expect(stage.backdrop.id).toBe('box-room');
    expect(stage.cast.map((persona) => persona.id)).toEqual(['bolle', 'pixel', 'flora', 'knurr', 'mimi']);
    expect(stage).toMatchObject({ excluded: [], boardOpened: false, boardPointed: false });
  });

  it('keeps choice, exclusions and the marks of the board apart from each other', () => {
    const { db, child } = fresh();
    rooms.markBoardOpened(db, child.id, 10);
    rooms.saveRoomChoice(db, child.id, 'cutter', ['knurr', 'mimi', 'pixel']);
    rooms.saveExclusions(db, child.id, ['pixel'], ['knurr', 'mimi', 'bolle']);
    rooms.markBoardPointed(db, child.id, 20);
    rooms.markBoardOpened(db, child.id, 30);
    expect(rooms.getRoomSetup(db, child.id)).toEqual({
      backdrop: 'cutter',
      cast: ['knurr', 'mimi', 'bolle'],
      excluded: ['pixel'],
      boardOpenedAt: 10,
      boardPointedAt: 20,
    });
  });

  it('remembers when an occasion was met, per place', () => {
    const { db, child } = fresh();
    rooms.markOccasion(db, child.id, 'bakery', 'timer', 5);
    rooms.markOccasion(db, child.id, 'bakery', 'timer', 9);
    rooms.markOccasion(db, child.id, 'cutter', 'crate', 7);
    expect([...rooms.occasionsMet(db, child.id, 'bakery')]).toEqual([['timer', 9]]);
    expect([...rooms.occasionsMet(db, child.id, 'cutter')]).toEqual([['crate', 7]]);
  });

  it('goes with the profile when that is deleted', () => {
    const { db, child } = fresh();
    rooms.saveRoomChoice(db, child.id, 'cutter', ['knurr', 'mimi', 'pixel']);
    rooms.markOccasion(db, child.id, 'cutter', 'crate', 7);
    store.deleteChild(db, child.id);
    expect(db.prepare('SELECT COUNT(*) AS n FROM room_setups').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM occasions_met').get()).toEqual({ n: 0 });
  });

  it('shows the child the place, the cast and a board without the excluded characters', () => {
    const { db, child } = fresh();
    rooms.saveRoomChoice(db, child.id, 'bakery', ['bolle', 'mimi', 'pixel']);
    rooms.saveExclusions(db, child.id, ['knurr'], ['bolle', 'mimi', 'pixel']);
    const view = stageView(content, loadStage(db, content, child.id), 'de', true);
    expect(view.place).toEqual({ id: 'bakery', name: 'Backstube', art: 'bakery', price: 0, open: true });
    expect(view.cast.map((character) => character.id)).toEqual(['bolle', 'mimi', 'pixel']);
    // The history may still hold lines of an excluded character, so its name and picture stay known.
    expect(view.characters.map((character) => character.id)).toEqual(['bolle', 'pixel', 'flora', 'knurr', 'mimi']);
    expect(view.board?.characters.map((character) => character.id)).toEqual(['bolle', 'pixel', 'flora', 'mimi']);
    expect(view.board?.places.map((entry) => entry.name)).toEqual([
      'Kistenzimmer',
      'Backstube',
      'Baumhaus',
      'Kutter im Hafen',
    ]);
    expect(view.board?.fresh).toBe(true);
    // The first visit has no signpost.
    expect(stageView(content, loadStage(db, content, child.id), 'fr', false)).toMatchObject({
      place: { name: 'Bakery' },
      board: null,
    });
  });
});
