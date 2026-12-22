/**
 * What the parent area shows about one child (specification section 11.1): an overview, the
 * typing progress, what the visits were about, and what the characters noticed as a worry.
 * Numbers, dates and words from fixed lists. The one sentence a model wrote per visit names
 * topics and never quotes; what the child wrote is in here only where section 10.3 allows it.
 */
import type { TopicId } from './room.ts';
import type { KeySum } from './typing.ts';

/** The kinds of characters whose first use is a step of its own (section 9.1). */
export const MILESTONES = ['capitals', 'punctuation', 'special', 'digits'] as const;
export type Milestone = (typeof MILESTONES)[number];

/** The few numbers of a child that the list of children shows at a glance. */
export type ChildSummary = {
  childId: string;
  /** When the newest visit began. null: the child has not been in the room yet. */
  lastVisit: number | null;
  /** Minutes in the room since Monday, a visit that is running included. */
  minutesThisWeek: number;
  /** The stars the child has earned in all. */
  stars: number;
  /** Notes about worries that no parent has marked as seen, and how many of them are serious. */
  openFlags: number;
  openSerious: number;
};

/** The typing of one week. Sums only, as the server keeps them (section 9.2). */
export type TypingWeek = {
  /** The Monday the week begins on, as a local date (2026-12-14). */
  week: string;
  strokes: number;
  deleted: number;
  /** Milliseconds of typing, pauses left out. */
  activeMs: number;
  messages: number;
  /** Characters from an on-screen keyboard. They count for nothing else. */
  soft: number;
  /** Words to type whose text is known: characters there were to type, and how many of the first try differed. */
  targetChars: number;
  targetErrors: number;
};

export type TypingReport = {
  /** The Monday of the week the report was made in, by the clock of the household. */
  thisWeek: string;
  /** The weeks of the trend in which the child typed, oldest first. A week without typing has no entry. */
  weeks: TypingWeek[];
  /** Every key of the newest four weeks, for the picture of the keyboard. */
  keys: KeySum[];
  /** The milestones the play language has. reachedAt null: not yet. */
  milestones: Array<{ kind: Milestone; reachedAt: number | null }>;
};

export type VisitReport = {
  startedAt: number;
  /** null while the visit is running. */
  endedAt: number | null;
  /** One sentence about the topics, written by the model at the end of the visit. null: there is none. */
  line: string | null;
  /** The games the child finished in this visit, by the name the parent area has for them. */
  games: Array<{ name: string; stars: number }>;
};

export type FlagReport = {
  id: string;
  at: number;
  level: 'mild' | 'serious';
  topic: TopicId;
  /** The worry concerns the home: then there is no paraphrase, no wording and no tip (section 10.3). */
  homeRelated: boolean;
  /** One sentence of the model without a quote. Only for a serious note that does not concern the home. */
  paraphrase: string | null;
  /** What the child wrote. Only when the parents switched that on, and never for the home. */
  verbatim: string | null;
  seen: boolean;
};

export type ChildReport = {
  summary: ChildSummary;
  typing: TypingReport;
  /** The newest visits, newest first. */
  visits: VisitReport[];
  /** Notes about worries, newest first. */
  flags: FlagReport[];
};

/** Actions of parents that have consequences (section 11.1). */
export const PARENT_ACTIONS = [
  'memory-reset',
  'profile-deleted',
  'device-revoked',
  'verbatim-on',
  'verbatim-off',
  'day-extended',
  'retention-changed',
  'webhook-set',
  'webhook-removed',
] as const;
export type ParentActionKind = (typeof PARENT_ACTIONS)[number];
/** One line of the log. The names are kept as they were when it happened. */
export type ParentActionEntry = { at: number; parentName: string; action: ParentActionKind; subject: string };

/* ------------------------------------------------------------ what the numbers say */

/** The trend reaches back half a year. Older weeks stay stored until the profile goes. */
export const TREND_WEEKS = 26;
/** With fewer keystrokes a speed or a share of corrections is chance. Such a week or period shows none. */
export const RATE_MIN_STROKES = 50;

/** What sums of typing say, in the four measures of section 9.5. */
export type TypingLevel = {
  /** Keystrokes per minute of typing time. null: too little typing to say. */
  speed: number | null;
  /** Deleting keystrokes per 100 keystrokes. null: too little typing to say. */
  corrections: number | null;
  strokes: number;
  /** Minutes of typing, pauses left out. */
  minutes: number;
};

export function levelOf(weeks: readonly TypingWeek[]): TypingLevel {
  let strokes = 0;
  let deleted = 0;
  let activeMs = 0;
  for (const week of weeks) {
    strokes += week.strokes;
    deleted += week.deleted;
    activeMs += week.activeMs;
  }
  const enough = strokes >= RATE_MIN_STROKES && activeMs > 0;
  return {
    speed: enough ? Math.round(strokes / (activeMs / 60_000)) : null,
    corrections: enough ? Math.round((deleted / strokes) * 100) : null,
    strokes,
    minutes: Math.round(activeMs / 60_000),
  };
}

/** The Monday a number of weeks before the given one. Dates only, so no clock change can shift it. */
export function weekBefore(week: string, weeks = 1): string {
  const [year = 1970, month = 1, day = 1] = week.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - 7 * weeks)).toISOString().slice(0, 10);
}

export type TrendWeek = TypingLevel & { week: string };

/** One entry per week of the trend, oldest first, the given week last. A week without typing is empty. */
export function trendOf(weeks: readonly TypingWeek[], thisWeek: string, count = TREND_WEEKS): TrendWeek[] {
  const byWeek = new Map(weeks.map((week) => [week.week, week]));
  return Array.from({ length: count }, (_, index) => {
    const week = weekBefore(thisWeek, count - 1 - index);
    const sums = byWeek.get(week);
    return { week, ...levelOf(sums ? [sums] : []) };
  });
}

/** A key needs this many timed keystrokes before the picture of the keyboard gives it a shade. */
export const HEAT_MIN_TIMED = 5;
/** Where one shade ends and the next begins: the time to a key against the child's own average. */
export const HEAT_STEPS = [0.8, 1, 1.25, 1.6] as const;

export type KeyHeat = {
  /** The physical key, whatever the layout prints on it. */
  code: string;
  /** The character the child typed most with this key. */
  char: string;
  /** Keystrokes on the key, whatever character they gave. */
  count: number;
  /** Mean milliseconds to get to the key for that character. null: too few keystrokes with a time. */
  ms: number | null;
  /** How often a character of this key was taken back straight away. */
  undone: number;
  /** 0 for clearly quicker than the child's own average up to 4 for clearly slower. null: no shade. */
  step: 0 | 1 | 2 | 3 | 4 | null;
};

/**
 * The picture of the keyboard: per physical key how long the child takes to get to it, against the
 * child's own average and never against a norm. The time is that of the character typed most with
 * the key, because a capital letter also carries the way to the Shift key.
 */
export function heatOf(keys: readonly KeySum[]): { keys: KeyHeat[]; averageMs: number | null } {
  const byCode = new Map<string, { main: KeySum; count: number; undone: number }>();
  for (const key of keys) {
    const entry = byCode.get(key.code);
    if (!entry) byCode.set(key.code, { main: key, count: key.count, undone: key.undone });
    else {
      entry.count += key.count;
      entry.undone += key.undone;
      if (key.count > entry.main.count) entry.main = key;
    }
  }
  let ms = 0;
  let timed = 0;
  for (const { main } of byCode.values()) {
    if (main.timed < HEAT_MIN_TIMED) continue;
    ms += main.ms;
    timed += main.timed;
  }
  const averageMs = timed > 0 ? ms / timed : null;
  const heat = [...byCode.entries()].map(([code, { main, count, undone }]): KeyHeat => {
    const own = main.timed >= HEAT_MIN_TIMED ? main.ms / main.timed : null;
    const ratio = own !== null && averageMs ? own / averageMs : null;
    const step = ratio === null ? null : (HEAT_STEPS.filter((limit) => ratio >= limit).length as KeyHeat['step']);
    return { code, char: main.char, count, ms: own === null ? null : Math.round(own), undone, step };
  });
  return { keys: heat, averageMs: averageMs === null ? null : Math.round(averageMs) };
}
