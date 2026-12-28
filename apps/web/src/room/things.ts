import type { Thing } from '@plauderkiste/shared';

/**
 * The drawings of the star shop (specification section 8.4). Like the characters and the places
 * they are files of this repository that the build puts into the bundle. A drawing is found by
 * the identifier of its thing: art/things/<id>.svg.
 */
const FILES = import.meta.glob<string>('./art/things/*.svg', { query: '?raw', import: 'default', eager: true });

const ART = new Map(
  Object.entries(FILES).map(([path, markup]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), markup]),
);

/** A thing without a drawing shows nothing. That can only be content newer than this interface. */
export const thingArt = (id: string): string => ART.get(id) ?? '';

/** The box every kind of thing is drawn in, for showing it by itself on a shelf. */
const BOXES = {
  sky: '-80 -80 160 160',
  hang: '-115 -5 230 230',
  perch: '-55 -82 110 92',
  top: '-80 -138 160 152',
  eyes: '-100 -56 200 112',
  neck: '-78 -36 156 112',
  sticker: '0 0 100 100',
} as const;

export const thingBox = (thing: Thing): string =>
  thing.kind === 'decoration' ? BOXES[thing.spot] : thing.kind === 'accessory' ? BOXES[thing.slot] : BOXES.sticker;

/**
 * Puts content into an empty group a drawing keeps for it. The places are part of the artwork:
 * `<g class="thing-at" data-at="hang" …></g>` in a place, `<g class="wear-at" data-at="top" …></g>`
 * in a character. A drawing without the group stays as it is.
 */
function intoGroup(markup: string, opening: string, content: string): string {
  const start = markup.indexOf(opening);
  if (start < 0 || !content) return markup;
  const end = markup.indexOf('>', start) + 1;
  return `${markup.slice(0, end)}${content}${markup.slice(end)}`;
}

/** What a place or a character keeps a group for, and the thing that goes there. */
export type Fitting = { at: string; id: string };

const fit = (markup: string, holder: 'thing-at' | 'wear-at', fittings: readonly Fitting[]): string =>
  fittings.reduce(
    (result, { at, id }) => intoGroup(result, `<g class="${holder}" data-at="${at}"`, thingArt(id)),
    markup,
  );

/** A character's drawing with what it wears. */
export const dressed = (markup: string, worn: readonly Fitting[]): string => fit(markup, 'wear-at', worn);

const STAR = 'M0,-7 L2,-2.400 L7,-2 L3.200,1.300 L4.400,6.200 L0,3.600 L-4.400,6.200 L-3.200,1.300 L-7,-2 L-2,-2.400 Z';
/** The jar holds this many stars at most. More than that are still counted next to the input box. */
const JAR_HOLDS = 12;

/** The stars in the jar that stands in every place: three to a layer, a little askew, from the bottom up. */
function jarStars(count: number): string {
  const stars: string[] = [];
  for (let index = 0; index < Math.min(Math.max(count, 0), JAR_HOLDS); index++) {
    const layer = Math.floor(index / 3);
    const x = 14 + (index % 3) * 15 + (layer % 2 === 0 ? 0 : 2);
    const y = 71 - layer * 12.5;
    const turn = ((index * 37) % 50) - 25;
    stars.push(
      `<path d="${STAR}" transform="translate(${x} ${y}) rotate(${turn})" fill="${index % 2 === 0 ? '#FFD24A' : '#FFE27A'}"/>`,
    );
  }
  return stars.join('');
}

/** A place's drawing with the decoration that is out, and with the child's stars in the jar. */
export const decorated = (markup: string, placed: readonly Fitting[], stars: number): string =>
  intoGroup(fit(markup, 'thing-at', placed), '<g class="jar-stars"', jarStars(stars));
