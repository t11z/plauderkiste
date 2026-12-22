import type { Chapter } from '../guide.ts';
import { aVisit } from './a-visit.tsx';
import { charactersAndPlaces } from './characters-and-places.tsx';
import { memoryAndPrivacy } from './memory-and-privacy.tsx';
import { settingUp } from './setting-up.tsx';
import { smallGamesAndStars } from './small-games-and-stars.tsx';
import { theReport } from './the-report.tsx';
import { timeAndCost } from './time-and-cost.tsx';
import { worries } from './worries.tsx';

/** The chapters in reading order. Each plays in one of the eight places. */
export const CHAPTERS: Chapter[] = [
  settingUp,
  aVisit,
  charactersAndPlaces,
  smallGamesAndStars,
  theReport,
  worries,
  timeAndCost,
  memoryAndPrivacy,
];
