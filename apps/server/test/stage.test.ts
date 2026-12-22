import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
import { CONTENT_DIR, kim, shipped } from './helpers.ts';

const content = loadContent(CONTENT_DIR);
const place = (id: string): Backdrop => {
  const backdrop = content.backdrops.get(id);
  if (!backdrop) throw new Error(`No backdrop "${id}".`);
  return backdrop;
};

const NOON = new Date(2026, 0, 5, 12).getTime();
const NIGHT = new Date(2026, 0, 5, 20).getTime();

describe('the backdrops', () => {
  it('are the eight places of Appendix E: four free ones with the box room first, then four for 40 stars', () => {
    expect([...content.backdrops.keys()]).toEqual([
      'box-room',
      'bakery',
      'tree-house',
      'cutter',
      'workshop',
      'reading-corner',
      'observatory',
      'garden',
    ]);
    expect(content.starterBackdrop).toBe('box-room');
    for (const backdrop of content.backdrops.values()) {
      expect(backdrop.price, backdrop.id).toBe(backdrop.number <= 4 ? 0 : 40);
      expect(Object.keys(backdrop.names), backdrop.id).toEqual(expect.arrayContaining(['de', 'en']));
    }
    expect([...content.backdrops.values()].map((backdrop) => backdrop.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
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

  it('give every character of the starter cast a home, three of them in a free place, and nobody two', () => {
    expect(place('box-room').home).toEqual([]);
    expect(place('bakery').home[0]).toBe('bolle');
    expect(place('tree-house').home[0]).toBe('flora');
    expect(place('cutter').home[0]).toBe('knurr');
    expect(place('workshop').home[0]).toBe('pixel');
    expect(place('reading-corner').home[0]).toBe('mimi');
    const homes = [...content.backdrops.values()].flatMap((backdrop) => backdrop.home);
    expect(new Set(homes).size).toBe(homes.length);
    // All twenty characters of Appendix B have a home, each exactly one.
    expect(homes).toHaveLength(20);
    expect([...homes].sort()).toEqual(shipped().sort());
  });

  it('are hosted in the two last places since Luna and Gigi ship', () => {
    expect(hostOf(place('observatory'), shipped())).toBe('luna');
    expect(hostOf(place('garden'), shipped())).toBe('gigi');
  });

  it('name only quests that exist, each place its own', () => {
    for (const backdrop of content.backdrops.values()) {
      for (const quest of backdrop.quests) expect(content.quests.has(quest), `${backdrop.id}/${quest}`).toBe(true);
      expect(new Set(backdrop.quests).size, backdrop.id).toBe(backdrop.quests.length);
    }
  });

  it('have a drawing of their own each, and the child view knows it', () => {
    // A place without a drawing borrows the box room's without a word, so a forgotten folder would
    // show as a second box room and nothing else would notice.
    const web = resolve(import.meta.dirname, '../../web/src/room');
    const registry = readFileSync(resolve(web, 'places.ts'), 'utf8');
    const arts = [...content.backdrops.values()].map((backdrop) => backdrop.art);
    expect(new Set(arts).size).toBe(arts.length);
    for (const art of arts) {
      for (const layer of ['back', 'front']) {
        expect(existsSync(resolve(web, 'art/places', art, `${layer}.svg`)), `${art}/${layer}`).toBe(true);
        expect(registry, `${art}/${layer}`).toContain(`./art/places/${art}/${layer}.svg?raw`);
      }
    }
  });

  it('show the dome of the observatory closed by day and open after dusk, as its occasions say', () => {
    // The occasions of the observatory speak of a closed dome by day and an open one after dusk. The
    // drawing follows the same hours through one switch in the stylesheet.
    const web = resolve(import.meta.dirname, '../../web/src/room');
    const back = readFileSync(resolve(web, 'art/places/observatory/back.svg'), 'utf8');
    expect(back).toContain('class="shutter shutter-left"');
    expect(back).toContain('class="shutter shutter-right"');
    const css = readFileSync(resolve(web, 'room.css'), 'utf8');
    expect(css).toMatch(/\.room-view\[data-dusk\]\s*{\s*--dusk: 1;/);
    expect(css).toMatch(/\.shutter-left\s*{[^}]*var\(--dusk\)/);
    const stage = readFileSync(resolve(web, 'Stage.tsx'), 'utf8');
    // The same hours as isAfterDusk on the server.
    expect(stage).toContain('hour >= 18 || hour < 6');
    expect(isAfterDusk(new Date(2026, 0, 5, 18).getTime())).toBe(true);
    expect(isAfterDusk(new Date(2026, 0, 5, 17).getTime())).toBe(false);
    expect(isAfterDusk(new Date(2026, 0, 5, 5).getTime())).toBe(true);
    expect(isAfterDusk(new Date(2026, 0, 5, 6).getTime())).toBe(false);
  });

  it('keep the stars of the observatory for after dusk', () => {
    const sky = /\b(stars?|moon|shooting|dome open|open dome)\b/i;
    const byDay = place('observatory').occasions.filter((occasion) => occasion.when !== 'after-dusk');
    // By day the dome is closed: what can only be seen through it is not an occasion then.
    for (const occasion of byDay.filter((entry) => !entry.when)) {
      expect(occasion.text, occasion.id).not.toMatch(/\b(tonight|is out|open dome|dome open|dome is closed)\b/i);
    }
    expect(byDay.some((occasion) => occasion.when === 'day' && /dome is closed/i.test(occasion.text))).toBe(true);
    const afterDusk = place('observatory').occasions.filter((occasion) => occasion.when === 'after-dusk');
    expect(afterDusk.filter((occasion) => sky.test(occasion.text)).length).toBeGreaterThanOrEqual(5);
  });
});

describe('the characters', () => {
  it('are numbered as in Appendix B, without a gap, and come in that order', () => {
    const numbers = [...content.personas.values()].map((persona) => persona.number);
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    expect(shipped()).toEqual([
      'bolle',
      'pixel',
      'flora',
      'knurr',
      'mimi',
      'luna',
      'zipp',
      'okto',
      'gigi',
      'hugo',
      'suri',
      'bodo',
      'nimbi',
      'funki',
      'theo',
      'kiki',
      'sputnik',
      'lotte',
      'piko',
      'quibbel',
    ]);
  });

  it('have a drawing each, and the child view knows it', () => {
    // A character without a drawing stands in the room as nothing at all.
    const web = resolve(import.meta.dirname, '../../web/src/room');
    const registry = readFileSync(resolve(web, 'rigs.ts'), 'utf8');
    for (const persona of content.personas.values()) {
      expect(existsSync(resolve(web, 'art', `${persona.rig}.svg`)), persona.id).toBe(true);
      expect(registry, persona.id).toContain(`./art/${persona.rig}.svg?raw`);
      expect(registry, persona.id).toMatch(new RegExp(`^  ${persona.rig}: \\{$`, 'm'));
    }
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
    expect(exclusionsAllowed(content, shipped().slice(3))).toBe(true);
    expect(exclusionsAllowed(content, shipped().slice(2))).toBe(false);
    expect(exclusionsAllowed(content, ['ghost'])).toBe(false);
    expect(exclusionsAllowed(content, ['pixel', 'pixel'])).toBe(false);
    expect(allowedCharacters(content, ['pixel', 'mimi']).map((persona) => persona.id)).toEqual(
      shipped('pixel', 'mimi'),
    );
  });
});

describe('the place of a room', () => {
  it('is the box room until the child has chosen, and again if the chosen place is gone', () => {
    expect(resolveBackdrop(content, null).id).toBe('box-room');
    expect(resolveBackdrop(content, 'bakery').id).toBe('bakery');
    expect(resolveBackdrop(content, 'moon-base').id).toBe('box-room');
  });

  it('is a place that costs stars only once the child has opened it', () => {
    expect(resolveBackdrop(content, 'garden').id).toBe('box-room');
    expect(resolveBackdrop(content, 'garden', new Set(['garden'])).id).toBe('garden');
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
    expect(view.characters.map((character) => character.id)).toEqual(shipped());
    expect(view.board?.characters.map((character) => character.id)).toEqual(shipped('knurr'));
    expect(view.board?.places.map((entry) => entry.name)).toEqual([
      'Kistenzimmer',
      'Backstube',
      'Baumhaus',
      'Kutter im Hafen',
      'Werkstatt',
      'Leseecke',
      'Sternwarte',
      'Garten',
    ]);
    expect(view.board?.fresh).toBe(true);
    // The first visit has no signpost.
    expect(stageView(content, loadStage(db, content, child.id), 'fr', false)).toMatchObject({
      place: { name: 'Boulangerie' },
      board: null,
    });
    // A language the place has no name in reads the English one.
    expect(stageView(content, loadStage(db, content, child.id), 'tr', false)).toMatchObject({
      place: { name: 'Bakery' },
      board: null,
    });
  });
});
