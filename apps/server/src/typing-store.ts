import type { KeySum } from '@plauderkiste/shared';
import type { Db } from './db.ts';

/**
 * Data access for the typing measurement (specification section 9). Every row is a sum over a
 * week or a session. Nothing here tells in which order or at what moment a key was pressed.
 */

export const MILESTONES = ['capitals', 'punctuation', 'special', 'digits'] as const;
export type Milestone = (typeof MILESTONES)[number];

export type WeekSums = {
  /** The Monday the week begins on, as a local date. */
  week: string;
  strokes: number;
  deleted: number;
  activeMs: number;
  messages: number;
  soft: number;
  targetChars: number;
  targetErrors: number;
};

type WeekRow = {
  week: string;
  strokes: number;
  deleted: number;
  active_ms: number;
  messages: number;
  soft: number;
  target_chars: number;
  target_errors: number;
};

/** Adds to the sums of a week. What is left out adds nothing. */
export function addToWeek(db: Db, childId: string, week: string, add: Partial<Omit<WeekSums, 'week'>>): void {
  db.prepare(
    `INSERT INTO typing_weeks (child_id, week, strokes, deleted, active_ms, messages, soft, target_chars, target_errors)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (child_id, week) DO UPDATE SET
       strokes = strokes + excluded.strokes,
       deleted = deleted + excluded.deleted,
       active_ms = active_ms + excluded.active_ms,
       messages = messages + excluded.messages,
       soft = soft + excluded.soft,
       target_chars = target_chars + excluded.target_chars,
       target_errors = target_errors + excluded.target_errors`,
  ).run(
    childId,
    week,
    add.strokes ?? 0,
    add.deleted ?? 0,
    add.activeMs ?? 0,
    add.messages ?? 0,
    add.soft ?? 0,
    add.targetChars ?? 0,
    add.targetErrors ?? 0,
  );
}

/** The weeks of a child from the given one on, oldest first. */
export function weeksSince(db: Db, childId: string, week: string): WeekSums[] {
  const rows = db
    .prepare(
      `SELECT week, strokes, deleted, active_ms, messages, soft, target_chars, target_errors
       FROM typing_weeks WHERE child_id = ? AND week >= ? ORDER BY week`,
    )
    .all(childId, week) as WeekRow[];
  return rows.map((row) => ({
    week: row.week,
    strokes: row.strokes,
    deleted: row.deleted,
    activeMs: row.active_ms,
    messages: row.messages,
    soft: row.soft,
    targetChars: row.target_chars,
    targetErrors: row.target_errors,
  }));
}

export function addKeys(db: Db, childId: string, week: string, keys: readonly KeySum[]): void {
  const add = db.prepare(
    `INSERT INTO key_stats (child_id, week, code, char, count, ms, timed, undone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (child_id, week, code, char) DO UPDATE SET
       count = count + excluded.count,
       ms = ms + excluded.ms,
       timed = timed + excluded.timed,
       undone = undone + excluded.undone`,
  );
  for (const key of keys) add.run(childId, week, key.code, key.char, key.count, key.ms, key.timed, key.undone);
}

/** The keys of a child from the given week on, summed over the weeks. */
export function keysSince(db: Db, childId: string, week: string): KeySum[] {
  return db
    .prepare(
      `SELECT code, char, SUM(count) AS count, SUM(ms) AS ms, SUM(timed) AS timed, SUM(undone) AS undone
       FROM key_stats WHERE child_id = ? AND week >= ? GROUP BY code, char ORDER BY code, char`,
    )
    .all(childId, week) as KeySum[];
}

export function addToSession(
  db: Db,
  sessionId: string,
  add: { strokes: number; deleted: number; activeMs: number },
): void {
  db.prepare(
    `UPDATE play_sessions SET typed_strokes = typed_strokes + ?, typed_deleted = typed_deleted + ?, typed_ms = typed_ms + ?
     WHERE id = ?`,
  ).run(add.strokes, add.deleted, add.activeMs, sessionId);
}

export function sessionTyping(db: Db, sessionId: string): { strokes: number; deleted: number; activeMs: number } {
  const row = db
    .prepare('SELECT typed_strokes, typed_deleted, typed_ms FROM play_sessions WHERE id = ?')
    .get(sessionId) as { typed_strokes: number; typed_deleted: number; typed_ms: number } | undefined;
  return { strokes: row?.typed_strokes ?? 0, deleted: row?.typed_deleted ?? 0, activeMs: row?.typed_ms ?? 0 };
}

export type MilestoneState = { kind: Milestone; messages: number; reachedAt: number | null };

export function milestones(db: Db, childId: string): MilestoneState[] {
  const rows = db
    .prepare('SELECT kind, messages, reached_at FROM typing_milestones WHERE child_id = ?')
    .all(childId) as Array<{ kind: Milestone; messages: number; reached_at: number | null }>;
  return rows.map((row) => ({ kind: row.kind, messages: row.messages, reachedAt: row.reached_at }));
}

/**
 * Counts one more message in which the child used a kind of character. With the message that
 * makes it enough the milestone is reached, once and for good. Returns whether that was now.
 */
export function countMilestone(db: Db, childId: string, kind: Milestone, enough: number, now: number): boolean {
  db.prepare(
    `INSERT INTO typing_milestones (child_id, kind, messages) VALUES (?, ?, 1)
     ON CONFLICT (child_id, kind) DO UPDATE SET messages = messages + 1`,
  ).run(childId, kind);
  const result = db
    .prepare(
      'UPDATE typing_milestones SET reached_at = ? WHERE child_id = ? AND kind = ? AND reached_at IS NULL AND messages >= ?',
    )
    .run(now, childId, kind, enough);
  return result.changes > 0;
}
