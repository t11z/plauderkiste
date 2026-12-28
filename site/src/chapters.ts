import type { PersonaId } from '@plauderkiste/shared';

/** Where a page of the guide plays, and who is there. The texts are in site/text, by language. */
export type Scene = { slug: string; place: string; cast: PersonaId[] };

export const HOME: Scene = { slug: '', place: 'box-room', cast: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'] };

/** The chapters in reading order. Each plays in one of the eight places. */
export const CHAPTERS: Scene[] = [
  { slug: 'setting-up', place: 'workshop', cast: ['pixel', 'bodo', 'funki'] },
  { slug: 'a-visit', place: 'box-room', cast: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'] },
  { slug: 'characters-and-places', place: 'tree-house', cast: ['flora', 'zipp', 'suri'] },
  { slug: 'small-games-and-stars', place: 'garden', cast: ['gigi', 'nimbi', 'piko', 'quibbel'] },
  { slug: 'the-report', place: 'observatory', cast: ['luna', 'hugo', 'sputnik'] },
  { slug: 'worries', place: 'reading-corner', cast: ['mimi', 'theo', 'kiki'] },
  { slug: 'time-and-cost', place: 'bakery', cast: ['bolle', 'hugo'] },
  { slug: 'memory-and-privacy', place: 'cutter', cast: ['knurr', 'okto', 'lotte'] },
];
