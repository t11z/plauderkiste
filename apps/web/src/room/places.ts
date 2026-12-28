import bakeryBack from './art/places/bakery/back.svg?raw';
import bakeryDefs from './art/places/bakery/defs.svg?raw';
import bakeryFront from './art/places/bakery/front.svg?raw';
import boxRoomBack from './art/places/box-room/back.svg?raw';
import boxRoomFront from './art/places/box-room/front.svg?raw';
import cutterBack from './art/places/cutter/back.svg?raw';
import cutterFront from './art/places/cutter/front.svg?raw';
import gardenBack from './art/places/garden/back.svg?raw';
import gardenFront from './art/places/garden/front.svg?raw';
import observatoryBack from './art/places/observatory/back.svg?raw';
import observatoryDefs from './art/places/observatory/defs.svg?raw';
import observatoryFront from './art/places/observatory/front.svg?raw';
import readingCornerBack from './art/places/reading-corner/back.svg?raw';
import readingCornerDefs from './art/places/reading-corner/defs.svg?raw';
import readingCornerFront from './art/places/reading-corner/front.svg?raw';
import treeHouseBack from './art/places/tree-house/back.svg?raw';
import treeHouseFront from './art/places/tree-house/front.svg?raw';
import workshopBack from './art/places/workshop/back.svg?raw';
import workshopDefs from './art/places/workshop/defs.svg?raw';
import workshopFront from './art/places/workshop/front.svg?raw';

/**
 * The drawings of the places a room can play in (specification section 15.3). All are built alike:
 * 1600 by 900 units, the floor begins at 640, the characters stand in a row on it, and the corner
 * at the lower right stays free for the signpost. Colours that change with the time of day come
 * from the stylesheet.
 */
export type PlaceArt = {
  /** Everything behind the characters, and everything in front of them. */
  back: string;
  front: string;
  /** Gradients and clip paths of this place. Their ids are unique across all places. */
  defs: string;
};

const PLACES: Record<string, PlaceArt> = {
  'box-room': { back: boxRoomBack, front: boxRoomFront, defs: '' },
  bakery: { back: bakeryBack, front: bakeryFront, defs: bakeryDefs },
  'tree-house': { back: treeHouseBack, front: treeHouseFront, defs: '' },
  cutter: { back: cutterBack, front: cutterFront, defs: '' },
  workshop: { back: workshopBack, front: workshopFront, defs: workshopDefs },
  'reading-corner': { back: readingCornerBack, front: readingCornerFront, defs: readingCornerDefs },
  observatory: { back: observatoryBack, front: observatoryFront, defs: observatoryDefs },
  garden: { back: gardenBack, front: gardenFront, defs: '' },
};

export const hasPlaceArt = (art: string): boolean => art in PLACES;
/** A place without a drawing of its own borrows the box room's. */
export const placeArt = (art: string): PlaceArt => PLACES[art] ?? (PLACES['box-room'] as PlaceArt);
export const PLACE_DEFS = Object.values(PLACES)
  .map((place) => place.defs)
  .join('\n');

/** Where the signpost stands, in the units of the drawing: the same corner in every place. */
export const SIGNPOST = { x: 1466, y: 566, width: 134, height: 318 };
