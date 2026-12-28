import { QUEST_TYPES, type QuestType } from '@plauderkiste/shared';
import type { Db } from './db.ts';
import { OPEN_STATES, type QuestRun, type RunParams, type RunState } from './engine/quests.ts';
import { randomId } from './secrets.ts';

/**
 * Data access for quests and stars (specification section 8): the runs of a child, what the draw
 * needs to know about earlier ones, the stars, and the kinds of quests the parents switched off.
 */

type Row = {
  id: string;
  child_id: string;
  session_id: string;
  quest: string;
  host: string;
  state: RunState;
  params: string;
  contributions: number;
  chars: number;
  attempts: number;
  score: number;
  misses: number;
  stars: number | null;
  due: number;
  drawn_at: number;
  ended_at: number | null;
};

const COLUMNS =
  'id, child_id, session_id, quest, host, state, params, contributions, chars, attempts, score, misses, stars, due, drawn_at, ended_at';

function runOf(row: Row): QuestRun {
  let params: RunParams = {};
  try {
    const value: unknown = JSON.parse(row.params);
    if (value !== null && typeof value === 'object') params = value as RunParams;
  } catch {
    // A run whose parameters cannot be read is a run without parameters.
  }
  return {
    id: row.id,
    childId: row.child_id,
    sessionId: row.session_id,
    quest: row.quest,
    host: row.host,
    state: row.state,
    params,
    contributions: row.contributions,
    chars: row.chars,
    attempts: row.attempts,
    score: row.score,
    misses: row.misses,
    stars: row.stars,
    due: row.due === 1,
    drawnAt: row.drawn_at,
    endedAt: row.ended_at,
  };
}

export function createRun(
  db: Db,
  input: { childId: string; sessionId: string; quest: string; host: string; params: RunParams; now: number },
): QuestRun {
  const id = randomId();
  db.prepare(
    "INSERT INTO quest_runs (id, child_id, session_id, quest, host, state, params, drawn_at) VALUES (?, ?, ?, ?, ?, 'drawn', ?, ?)",
  ).run(id, input.childId, input.sessionId, input.quest, input.host, JSON.stringify(input.params), input.now);
  return {
    id,
    childId: input.childId,
    sessionId: input.sessionId,
    quest: input.quest,
    host: input.host,
    state: 'drawn',
    params: input.params,
    contributions: 0,
    chars: 0,
    attempts: 0,
    score: 0,
    misses: 0,
    stars: null,
    due: false,
    drawnAt: input.now,
    endedAt: null,
  };
}

/** Writes a run back as it stands. Who and what it is for never changes. */
export function saveRun(db: Db, run: QuestRun): void {
  db.prepare(
    `UPDATE quest_runs SET state = ?, contributions = ?, chars = ?, attempts = ?, score = ?, misses = ?, stars = ?, due = ?, ended_at = ?
     WHERE id = ?`,
  ).run(
    run.state,
    run.contributions,
    run.chars,
    run.attempts,
    run.score,
    run.misses,
    run.stars,
    run.due ? 1 : 0,
    run.endedAt,
    run.id,
  );
}

const open = OPEN_STATES.map((state) => `'${state}'`).join(', ');

/**
 * Ends whatever run of a child is still open, without the child's doing: the session is over, or
 * the server was stopped. Such a quest does not rest and can be drawn again.
 */
export function dropOpenRuns(db: Db, childId: string, now: number): void {
  db.prepare(`UPDATE quest_runs SET state = 'dropped', ended_at = ? WHERE child_id = ? AND state IN (${open})`).run(
    now,
    childId,
  );
}

/** For each quest, how its last run ended that reached the child, and when. */
export function lastRuns(db: Db, childId: string): Map<string, { state: RunState; at: number }> {
  const rows = db
    .prepare(
      `SELECT quest, state, ended_at FROM quest_runs
       WHERE child_id = ? AND state IN ('completed', 'declined', 'ignored') AND ended_at IS NOT NULL ORDER BY seq`,
    )
    .all(childId) as { quest: string; state: RunState; ended_at: number }[];
  return new Map(rows.map((row) => [row.quest, { state: row.state, at: row.ended_at }]));
}

/** The newest completed runs of a child, oldest first: what its usual level is worked out from. */
export function completedRuns(db: Db, childId: string, limit: number): { quest: string; chars: number }[] {
  const rows = db
    .prepare("SELECT quest, chars FROM quest_runs WHERE child_id = ? AND state = 'completed' ORDER BY seq DESC LIMIT ?")
    .all(childId, limit) as { quest: string; chars: number }[];
  return rows.reverse();
}

/** What a child finished, visit by visit: the quest and the stars it brought, in the order they ended. */
export function completedBySession(db: Db, childId: string): Map<string, { quest: string; stars: number }[]> {
  const rows = db
    .prepare(
      "SELECT session_id, quest, COALESCE(stars, 0) AS stars FROM quest_runs WHERE child_id = ? AND state = 'completed' ORDER BY seq",
    )
    .all(childId) as { session_id: string; quest: string; stars: number }[];
  const bySession = new Map<string, { quest: string; stars: number }[]>();
  for (const row of rows) {
    const list = bySession.get(row.session_id) ?? [];
    list.push({ quest: row.quest, stars: row.stars });
    bySession.set(row.session_id, list);
  }
  return bySession;
}

export function totalStars(db: Db, childId: string): number {
  const row = db.prepare('SELECT COALESCE(SUM(stars), 0) AS stars FROM quest_runs WHERE child_id = ?').get(childId) as {
    stars: number;
  };
  return row.stars;
}

/** How many quests reached the child in a session, and how many of them it turned down. */
export function sessionCounts(db: Db, sessionId: string): { offered: number; refused: number } {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(state NOT IN ('drawn', 'dropped')), 0) AS offered,
              COALESCE(SUM(state IN ('declined', 'ignored')), 0) AS refused
       FROM quest_runs WHERE session_id = ?`,
    )
    .get(sessionId) as { offered: number; refused: number };
  return row;
}

/** Completed runs of which something is still to come, newest first: a letter to answer, a story to continue. */
export function dueRuns(db: Db, childId: string, since: number): QuestRun[] {
  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM quest_runs WHERE child_id = ? AND due = 1 AND state = 'completed' AND ended_at >= ? ORDER BY seq DESC`,
    )
    .all(childId, since) as Row[];
  return rows.map(runOf);
}

/** What a session left to come back to: the digest is told, so that the memory keeps what it takes. */
export function followUps(db: Db, sessionId: string): QuestRun[] {
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM quest_runs WHERE session_id = ? AND due = 1 AND state = 'completed' ORDER BY seq`)
    .all(sessionId) as Row[];
  return rows.map(runOf);
}

export function settleDue(db: Db, runId: string): void {
  db.prepare('UPDATE quest_runs SET due = 0 WHERE id = ?').run(runId);
}

export function listRuns(db: Db, childId: string): QuestRun[] {
  const rows = db.prepare(`SELECT ${COLUMNS} FROM quest_runs WHERE child_id = ? ORDER BY seq`).all(childId) as Row[];
  return rows.map(runOf);
}

/* ------------------------------------------------- what the parents switched off */

export function questTypesOff(db: Db, childId: string): QuestType[] {
  const row = db.prepare('SELECT quest_types_off FROM room_setups WHERE child_id = ?').get(childId) as
    | { quest_types_off: string }
    | undefined;
  if (!row) return [];
  try {
    const value: unknown = JSON.parse(row.quest_types_off);
    if (!Array.isArray(value)) return [];
    return QUEST_TYPES.filter((type) => value.includes(type));
  } catch {
    return [];
  }
}

export function setQuestTypesOff(db: Db, childId: string, off: readonly QuestType[]): void {
  db.prepare(
    `INSERT INTO room_setups (child_id, quest_types_off) VALUES (?, ?)
     ON CONFLICT (child_id) DO UPDATE SET quest_types_off = excluded.quest_types_off`,
  ).run(childId, JSON.stringify(QUEST_TYPES.filter((type) => off.includes(type))));
}
