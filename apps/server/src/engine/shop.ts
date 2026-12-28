import { IN_THE_ROOM, type Language, type Shop } from '@plauderkiste/shared';
import { type Content, type ShopThing, thingOf } from '../content.ts';
import { type Db, tx } from '../db.ts';
import { totalStars } from '../quest-store.ts';
import * as store from '../shop-store.ts';

/**
 * The star shop (specification section 8.4): what stars buy, and where the bought things are. All
 * of it is identifiers of shipped content. Nothing here is typed by the child or sent to a model.
 */

/** The stars a child has to spend: what its quests brought, minus what it paid for. */
export function starsLeft(db: Db, childId: string): number {
  return Math.max(0, totalStars(db, childId) - store.spentStars(db, childId));
}

/** The places a child opened with stars. */
export function boughtBackdrops(db: Db, childId: string): Set<string> {
  return new Set(
    store
      .listUnlocks(db, childId)
      .filter((unlock) => unlock.kind === 'backdrop')
      .map((unlock) => unlock.ref),
  );
}

/** What a child owns of the things that are shipped, with where each is in use. */
function ownedThings(db: Db, content: Content, childId: string): Array<{ thing: ShopThing; usedBy: string | null }> {
  return store.listUnlocks(db, childId).flatMap((unlock) => {
    const thing = unlock.kind === 'thing' ? content.things.get(unlock.ref) : undefined;
    return thing ? [{ thing, usedBy: unlock.usedBy }] : [];
  });
}

/** The star shop as the child view shows it. A thing that is no longer shipped is simply not there. */
export function shopView(db: Db, content: Content, childId: string, language: Language): Shop {
  const owned = ownedThings(db, content, childId);
  const worn: Shop['worn'] = {};
  for (const { thing, usedBy } of owned) {
    if (thing.kind === 'accessory' && usedBy !== null && content.personas.has(usedBy)) worn[usedBy] = thing.id;
  }
  return {
    things: [...content.things.values()].map((thing) => thingOf(thing, language)),
    owned: owned.map(({ thing }) => thing.id),
    placed: owned.flatMap(({ thing, usedBy }) =>
      thing.kind === 'decoration' && usedBy === IN_THE_ROOM ? [thing.id] : [],
    ),
    worn,
  };
}

export type BuyResult = 'bought' | 'unknown' | 'owned' | 'too-few-stars';

/**
 * Buys a thing of the star shop or opens a place, if the child has the stars for it. A decoration
 * goes out into the room at once and takes the spot of whatever stood there. What is bought stays
 * bought: nothing is ever sold back or taken away.
 */
export function buy(
  db: Db,
  content: Content,
  childId: string,
  kind: 'thing' | 'place',
  id: string,
  now: number,
): BuyResult {
  return tx(db, () => {
    const unlocks = store.listUnlocks(db, childId);
    const stars = starsLeft(db, childId);
    if (kind === 'place') {
      const backdrop = content.backdrops.get(id);
      if (!backdrop || backdrop.price === 0) return 'unknown';
      if (unlocks.some((unlock) => unlock.kind === 'backdrop' && unlock.ref === id)) return 'owned';
      if (stars < backdrop.price) return 'too-few-stars';
      store.addUnlock(db, { childId, kind: 'backdrop', ref: id, price: backdrop.price, now, usedBy: null });
      return 'bought';
    }
    const thing = content.things.get(id);
    if (!thing) return 'unknown';
    if (unlocks.some((unlock) => unlock.kind === 'thing' && unlock.ref === id)) return 'owned';
    if (stars < thing.price) return 'too-few-stars';
    store.addUnlock(db, { childId, kind: 'thing', ref: id, price: thing.price, now, usedBy: null });
    if (thing.kind === 'decoration') place(db, content, childId, id, IN_THE_ROOM);
    return 'bought';
  });
}

/**
 * Says where a thing the child owns goes. by: "room" puts a decoration out, a character puts an
 * accessory on, null puts either away. A spot holds one decoration and a character wears one
 * accessory, so whatever was there before is put away. Returns false for what cannot be:
 * a thing the child does not own, a sticker, a decoration on a character.
 */
export function use(db: Db, content: Content, childId: string, thingId: string, by: string | null): boolean {
  return tx(db, () => place(db, content, childId, thingId, by));
}

function place(db: Db, content: Content, childId: string, thingId: string, by: string | null): boolean {
  const owned = ownedThings(db, content, childId);
  const mine = owned.find(({ thing }) => thing.id === thingId);
  if (!mine) return false;
  const { thing } = mine;
  if (thing.kind === 'sticker') return false;
  if (by === null) {
    store.setUse(db, childId, thing.id, null);
    return true;
  }
  if (thing.kind === 'decoration') {
    if (by !== IN_THE_ROOM) return false;
    const inTheWay = owned.filter(
      (other) => other.thing.kind === 'decoration' && other.thing.spot === thing.spot && other.thing.id !== thing.id,
    );
    store.setUse(
      db,
      childId,
      thing.id,
      IN_THE_ROOM,
      inTheWay.map((other) => other.thing.id),
    );
    return true;
  }
  if (!content.personas.has(by)) return false;
  const inTheWay = owned.filter(
    (other) => other.thing.kind === 'accessory' && other.usedBy === by && other.thing.id !== thing.id,
  );
  store.setUse(
    db,
    childId,
    thing.id,
    by,
    inTheWay.map((other) => other.thing.id),
  );
  return true;
}
