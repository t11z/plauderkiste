import bodo from './art/bodo.svg?raw';
import bolle from './art/bolle.svg?raw';
import defs from './art/defs.svg?raw';
import flora from './art/flora.svg?raw';
import funki from './art/funki.svg?raw';
import gigi from './art/gigi.svg?raw';
import hugo from './art/hugo.svg?raw';
import knurr from './art/knurr.svg?raw';
import luna from './art/luna.svg?raw';
import mimi from './art/mimi.svg?raw';
import nimbi from './art/nimbi.svg?raw';
import okto from './art/okto.svg?raw';
import pixel from './art/pixel.svg?raw';
import suri from './art/suri.svg?raw';
import theo from './art/theo.svg?raw';
import zipp from './art/zipp.svg?raw';

/**
 * The drawings. Each character is an SVG rig with movable parts: the files under art/ are the
 * source, CSS moves the parts. A rig's origin lies between its feet, the body reaches into negative y.
 */
export type Rig = {
  /** The inside of the rig's root group, as shipped SVG markup. */
  markup: string;
  /** Colour of the character's speech bubble and name tag. White text must stay readable on it. */
  color: string;
  /** How far the figure reaches up, hat included. Speech bubbles sit just above. */
  top: number;
  /** The same with something from the star shop on its head. */
  crowned: number;
  /** Where the head is, for effects that start at the face. */
  face: number;
  /** A square around the head, for the history and other small pictures. */
  portrait: string;
  /** Half the width of the figure, for the area that reacts to a click. */
  reach: number;
  /** The small habit the character shows now and then: a class name and how long it stays. */
  habit: { name: string; ms: number };
};

const RIGS: Record<string, Rig> = {
  bolle: {
    markup: bolle,
    color: '#94561F',
    top: 590,
    crowned: 682,
    face: 360,
    portrait: '-150 -560 300 300',
    reach: 190,
    habit: { name: 'sniff', ms: 1500 },
  },
  pixel: {
    markup: pixel,
    color: '#0F857B',
    top: 398,
    crowned: 398,
    face: 250,
    portrait: '-135 -395 270 270',
    reach: 130,
    habit: { name: 'measure', ms: 1600 },
  },
  flora: {
    markup: flora,
    color: '#CF5F14',
    top: 484,
    crowned: 560,
    face: 340,
    portrait: '-135 -500 270 270',
    reach: 150,
    habit: { name: 'peer', ms: 1900 },
  },
  knurr: {
    markup: knurr,
    color: '#B5372F',
    top: 500,
    crowned: 576,
    face: 350,
    portrait: '-145 -512 290 290',
    reach: 150,
    habit: { name: 'tip', ms: 1400 },
  },
  mimi: {
    markup: mimi,
    color: '#7B4FB8',
    top: 428,
    crowned: 436,
    face: 290,
    portrait: '-145 -440 290 290',
    reach: 130,
    habit: { name: 'shy', ms: 1600 },
  },
  luna: {
    markup: luna,
    color: '#34489C',
    top: 488,
    crowned: 538,
    face: 330,
    portrait: '-185 -492 310 310',
    reach: 190,
    habit: { name: 'gaze', ms: 1900 },
  },
  zipp: {
    markup: zipp,
    color: '#2F8A3C',
    top: 480,
    crowned: 486,
    face: 320,
    portrait: '-180 -470 280 280',
    reach: 200,
    habit: { name: 'jog', ms: 1400 },
  },
  okto: {
    markup: okto,
    color: '#C23A8E',
    top: 484,
    crowned: 540,
    face: 260,
    portrait: '-150 -470 300 300',
    reach: 190,
    habit: { name: 'drum', ms: 1500 },
  },
  gigi: {
    markup: gigi,
    color: '#94700A',
    top: 574,
    crowned: 664,
    face: 460,
    portrait: '-140 -600 280 280',
    reach: 170,
    habit: { name: 'water', ms: 1800 },
  },
  hugo: {
    markup: hugo,
    color: '#1E78B4',
    top: 420,
    crowned: 480,
    face: 320,
    portrait: '-150 -440 300 300',
    reach: 140,
    habit: { name: 'tick', ms: 1600 },
  },
  suri: {
    markup: suri,
    color: '#5A6475',
    top: 478,
    crowned: 558,
    face: 345,
    portrait: '-125 -482 250 250',
    reach: 120,
    habit: { name: 'search', ms: 1900 },
  },
  bodo: {
    markup: bodo,
    color: '#0E7F99',
    top: 464,
    crowned: 548,
    face: 310,
    portrait: '-130 -474 260 260',
    reach: 150,
    habit: { name: 'slap', ms: 1500 },
  },
  nimbi: {
    markup: nimbi,
    color: '#A0479F',
    top: 408,
    crowned: 496,
    face: 300,
    portrait: '-120 -418 240 240',
    reach: 130,
    habit: { name: 'muse', ms: 2000 },
  },
  funki: {
    markup: funki,
    color: '#467A0E',
    top: 438,
    crowned: 496,
    face: 320,
    portrait: '-135 -444 270 270',
    reach: 150,
    habit: { name: 'sneeze', ms: 1700 },
  },
  theo: {
    markup: theo,
    color: '#8A2F52',
    top: 392,
    crowned: 466,
    face: 325,
    portrait: '-110 -402 220 220',
    reach: 135,
    habit: { name: 'doze', ms: 2600 },
  },
};

/** Until every character has a drawing of its own, an unknown one borrows Pixel's. */
export const rigOf = (id: string): Rig => RIGS[id] ?? (RIGS.pixel as Rig);
export const hasRig = (id: string): boolean => id in RIGS;

/** Gradients, patterns and clip paths the characters and all places share. */
export const SHARED_DEFS = defs;

/** Every place is drawn on 1600 by 900 units. Characters stand on its floor, which begins at 640. */
export const ROOM = { width: 1600, height: 900 };

export type Spot = { x: number; y: number; scale: number };

/**
 * Where the characters stand: in a row on the rug, a little smaller the more of them there are,
 * and alternately a step forward so the row does not look like a line-up.
 */
export function castSpots(count: number): Spot[] {
  const scale = Math.min(0.86, 3.3 / Math.max(count, 1));
  // The signpost stands at the right edge, so the row keeps more distance there.
  const left = 110;
  const right = 140;
  const lane = (ROOM.width - left - right) / Math.max(count, 1);
  return Array.from({ length: count }, (_, index) => ({
    x: Math.round(left + lane * (index + 0.5)),
    y: index % 2 === 0 ? 792 : 818,
    scale,
  }));
}

/** Width of a speech bubble in percent of the stage. */
const BUBBLE_WIDTH = 30;
const EDGE = 1.5;

export type BubbleBox = {
  /** Left edge and width in percent of the stage width. */
  left: number;
  width: number;
  /** Distance of the stage's bottom edge to the bubble's, in percent of the stage height. */
  bottom: number;
  /** Where the tail points down, in percent of the bubble's width. */
  tail: number;
};

/** A bubble hangs above its speaker, as centred as the edges of the stage allow, and above what the speaker has on its head. */
export function bubbleBox(spot: Spot, rig: Rig, crowned = false): BubbleBox {
  const centre = (spot.x / ROOM.width) * 100;
  const left = Math.min(Math.max(centre - BUBBLE_WIDTH / 2, EDGE), 100 - EDGE - BUBBLE_WIDTH);
  const head = spot.y - (crowned ? rig.crowned : rig.top) * spot.scale;
  return {
    left,
    width: BUBBLE_WIDTH,
    bottom: 100 - ((head - 30) / ROOM.height) * 100,
    tail: Math.min(Math.max(((centre - left) / BUBBLE_WIDTH) * 100, 14), 86),
  };
}

export const boxesCollide = (a: BubbleBox, b: BubbleBox): boolean =>
  a.left < b.left + b.width && b.left < a.left + a.width;
