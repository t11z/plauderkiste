import {
  type Child,
  type ChildReport,
  type ChildSummary,
  type FlagReport,
  type Language,
  TREND_WEEKS,
  type TypingReport,
  weekBefore,
} from '@plauderkiste/shared';
import type { Content } from './content.ts';
import type { Db } from './db.ts';
import { milestonesOf, WINDOW_WEEKS, weekOf } from './engine/typing.ts';
import * as memories from './memory-store.ts';
import * as questRuns from './quest-store.ts';
import * as rooms from './room-store.ts';
import * as typing from './typing-store.ts';

/**
 * What the parent area shows about one child (specification section 11.1). Everything here is
 * read from what the room already keeps: nothing is stored for the report alone, and nothing is
 * sent to a model.
 */

export const VISITS_IN_REPORT = 30;

/** Midnight of the Monday of the week a moment lies in, local time. */
function startOfWeek(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7)).getTime();
}

export function childSummary(db: Db, childId: string, now: number): ChildSummary {
  const [newest] = rooms.listVisits(db, childId, 1);
  const flags = memories.openFlags(db, childId);
  return {
    childId,
    lastVisit: newest?.startedAt ?? null,
    minutesThisWeek: Math.round(rooms.timeInRoomSince(db, childId, startOfWeek(now), now) / 60_000),
    stars: questRuns.totalStars(db, childId),
    openFlags: flags.open,
    openSerious: flags.serious,
  };
}

function typingReport(db: Db, child: Child, now: number): TypingReport {
  const reached = new Map(typing.milestones(db, child.id).map((state) => [state.kind, state.reachedAt]));
  const thisWeek = weekOf(now);
  return {
    thisWeek,
    weeks: typing.weeksSince(db, child.id, weekBefore(thisWeek, TREND_WEEKS - 1)),
    keys: typing.keysSince(db, child.id, weekBefore(thisWeek, WINDOW_WEEKS - 1)),
    milestones: milestonesOf(child.language).map((kind) => ({ kind, reachedAt: reached.get(kind) ?? null })),
  };
}

/**
 * The notes as section 10.3 lets parents see them. A mild note is a date and a topic. A serious one
 * adds the model's one sentence, and what the child wrote only if the parents switched that on and
 * the message is still stored. A note that concerns the home never carries either, whatever the
 * database holds.
 */
function flagReports(db: Db, childId: string, verbatim: boolean): FlagReport[] {
  return memories
    .listFlags(db, childId)
    .reverse()
    .map((flag) => {
      const detailed = flag.level === 'serious' && !flag.homeRelated;
      const message = detailed && verbatim && flag.messageId ? rooms.findMessage(db, flag.messageId) : null;
      return {
        id: flag.id,
        at: flag.at,
        level: flag.level,
        topic: flag.topic,
        homeRelated: flag.homeRelated,
        paraphrase: detailed ? flag.paraphrase : null,
        verbatim: message && message.childId === childId && message.author === 'child' ? message.text : null,
        seen: flag.seenAt !== null,
      };
    });
}

/** language: the language the parent reads in. The names of the small games come in it. */
export function childReport(db: Db, content: Content, child: Child, language: Language, now: number): ChildReport {
  const finished = questRuns.completedBySession(db, child.id);
  const nameOf = (id: string) => {
    const texts = content.quests.get(id)?.texts;
    return texts?.[language]?.name ?? texts?.en?.name ?? id;
  };
  return {
    summary: childSummary(db, child.id, now),
    typing: typingReport(db, child, now),
    visits: rooms.listVisits(db, child.id, VISITS_IN_REPORT).map((visit) => ({
      startedAt: visit.startedAt,
      endedAt: visit.endedAt,
      line: visit.parentLine,
      games: (finished.get(visit.id) ?? []).map((run) => ({ name: nameOf(run.quest), stars: run.stars })),
    })),
    flags: flagReports(db, child.id, rooms.verbatimOnSerious(db)),
  };
}
