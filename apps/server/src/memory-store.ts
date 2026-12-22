import type { AssessmentLevel, ParentActionEntry, ParentActionKind, RoomMessage, TopicId } from '@plauderkiste/shared';
import { type Db, tx } from './db.ts';
import { randomId } from './secrets.ts';

/**
 * Data access for what outlasts a session: the three layers of memory (specification section 7),
 * the digest that fills them, the flags of the assessment (section 10) and the log of what parents
 * did (section 11.1).
 */

const DAY = 24 * 60 * 60_000;

/** The list of facts holds at most this many. Beyond it the oldest go, whatever the digest says. */
export const MAX_FACTS = 40;
export const MAX_THREADS = 8;
/** How many summaries of earlier sessions the director reads. */
export const EPISODES_IN_PROMPT = 3;
/** A worry stays in memory this long, as a thread without details (section 7.3). */
export const SENSITIVE_THREAD_TTL = 14 * DAY;
export const FLAG_RETENTION = 90 * DAY;
export const TOPIC_LINE_RETENTION = 365 * DAY;
/** The log of what parents did names a child or a device, so it does not stay for ever either. */
export const ACTION_LOG_RETENTION = 365 * DAY;
/** A session whose digest failed this often stays without one. */
export const DIGEST_ATTEMPTS = 3;
/** How much of a session the digest reads. A longer one is summarised from its end. */
export const DIGEST_MESSAGES = 150;

export type Fact = { id: string; text: string };
export type Thread = { text: string; sensitive: boolean; createdAt: number };
export type Episode = { at: number; backdrop: string; text: string };
export type Memory = {
  /** Oldest first. */
  facts: Fact[];
  threads: Thread[];
  /** The newest few, oldest first. */
  episodes: Episode[];
  /** By character. */
  notes: Map<string, string>;
};

export const EMPTY_MEMORY: Memory = { facts: [], threads: [], episodes: [], notes: new Map() };

export function loadMemory(db: Db, childId: string, now: number): Memory {
  const facts = db.prepare('SELECT id, text FROM memory_facts WHERE child_id = ? ORDER BY seq').all(childId) as Fact[];
  const threads = db
    .prepare(
      'SELECT text, sensitive, created_at FROM memory_threads WHERE child_id = ? AND (sensitive = 0 OR created_at > ?) ORDER BY created_at, seq',
    )
    .all(childId, now - SENSITIVE_THREAD_TTL) as { text: string; sensitive: number; created_at: number }[];
  const episodes = db
    .prepare(
      'SELECT at, backdrop, text FROM (SELECT * FROM episodes WHERE child_id = ? ORDER BY at DESC LIMIT ?) ORDER BY at',
    )
    .all(childId, EPISODES_IN_PROMPT) as Episode[];
  const notes = db.prepare('SELECT persona, note FROM relation_notes WHERE child_id = ?').all(childId) as {
    persona: string;
    note: string;
  }[];
  return {
    facts,
    threads: threads.map((row) => ({ text: row.text, sensitive: row.sensitive === 1, createdAt: row.created_at })),
    episodes,
    notes: new Map(notes.map((row) => [row.persona, row.note])),
  };
}

/* ---------------------------------------------------------------------- digest */

export type EndedSession = {
  id: string;
  childId: string;
  endedAt: number;
  /** Where the session ended and who was in the room. Null for one that a restart cut off. */
  backdrop: string | null;
  cast: string[] | null;
};

/** Sessions of a child that are over and have no digest yet, oldest first. */
export function sessionsToDigest(db: Db, childId: string): EndedSession[] {
  const rows = db
    .prepare(
      `SELECT id, child_id, ended_at, backdrop, cast_ids FROM play_sessions
       WHERE child_id = ? AND ended_at IS NOT NULL AND digested_at IS NULL ORDER BY started_at`,
    )
    .all(childId) as {
    id: string;
    child_id: string;
    ended_at: number;
    backdrop: string | null;
    cast_ids: string | null;
  }[];
  return rows.map((row) => ({
    id: row.id,
    childId: row.child_id,
    endedAt: row.ended_at,
    backdrop: row.backdrop,
    cast: row.cast_ids === null ? null : (JSON.parse(row.cast_ids) as string[]),
  }));
}

/** Every child with a session that still waits for its digest. */
export function childrenToDigest(db: Db): string[] {
  const rows = db
    .prepare('SELECT DISTINCT child_id FROM play_sessions WHERE ended_at IS NOT NULL AND digested_at IS NULL')
    .all() as { child_id: string }[];
  return rows.map((row) => row.child_id);
}

/** What was shown in one session, oldest first. Reactions are left out: the digest is about what was said. */
export function sessionMessages(db: Db, sessionId: string, limit = DIGEST_MESSAGES): RoomMessage[] {
  const rows = db
    .prepare(
      'SELECT id, at, author, text, addressee FROM (SELECT * FROM messages WHERE session_id = ? ORDER BY seq DESC LIMIT ?) ORDER BY seq',
    )
    .all(sessionId, limit) as { id: string; at: number; author: string; text: string; addressee: string | null }[];
  return rows.map((row) => ({
    id: row.id,
    at: row.at,
    author: row.author,
    text: row.text,
    to: row.addressee,
    reactions: [],
  }));
}

/**
 * Whether a note about a worry of this session concerns the home. The note knows the message it
 * was written for, and the message knows its session.
 */
export function concernsHome(db: Db, sessionId: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 FROM flags WHERE home_related = 1
         AND message_id IN (SELECT id FROM messages WHERE session_id = ?) LIMIT 1`,
    )
    .get(sessionId);
  return row !== undefined;
}

/**
 * Takes back the line the parents read about a visit. For a worry about the home that is only
 * found once the visit has been summed up: the second check may answer after the child has left.
 */
export function withholdParentLine(db: Db, sessionId: string): void {
  db.prepare('UPDATE play_sessions SET parent_line = NULL WHERE id = ? AND parent_line IS NOT NULL').run(sessionId);
}

/** Closes a session without a summary: nothing was said in it, or its digest was given up on. */
export function skipDigest(db: Db, sessionId: string, now: number): void {
  db.prepare('UPDATE play_sessions SET digested_at = ? WHERE id = ? AND digested_at IS NULL').run(now, sessionId);
}

/** Notes a failed attempt. After DIGEST_ATTEMPTS the session stays without a digest. */
export function failDigest(db: Db, sessionId: string, now: number): void {
  db.prepare(
    `UPDATE play_sessions SET digest_attempts = digest_attempts + 1,
       digested_at = CASE WHEN digest_attempts + 1 >= ? THEN ? ELSE NULL END
     WHERE id = ? AND digested_at IS NULL`,
  ).run(DIGEST_ATTEMPTS, now, sessionId);
}

/** A digest after the checks of the engine: every text is clean and capped, every id is known. */
export type CleanDigest = {
  episode: string | null;
  facts: Array<{ op: 'add'; text: string } | { op: 'update'; id: string; text: string } | { op: 'remove'; id: string }>;
  /** The complete list of what is open after this session. */
  threads: Array<{ text: string; sensitive: boolean }>;
  notes: Array<{ persona: string; note: string }>;
  parentLine: string | null;
  topics: TopicId[];
};

/**
 * Writes a digest down. The session is claimed first: if it has a digest already, or the parents
 * reset the memory while the model was writing, nothing is stored and the answer is false.
 */
export function applyDigest(
  db: Db,
  session: { id: string; childId: string; at: number; backdrop: string },
  digest: CleanDigest,
  now: number,
): boolean {
  return tx(db, () => {
    const claimed = db
      .prepare(
        'UPDATE play_sessions SET digested_at = ?, parent_line = ?, topics = ? WHERE id = ? AND digested_at IS NULL',
      )
      .run(now, digest.parentLine, JSON.stringify(digest.topics), session.id);
    if (claimed.changes === 0) return false;
    const { childId } = session;

    if (digest.episode !== null) {
      db.prepare('INSERT INTO episodes (id, child_id, at, backdrop, text) VALUES (?, ?, ?, ?, ?)').run(
        randomId(),
        childId,
        session.at,
        session.backdrop,
        digest.episode,
      );
    }

    for (const fact of digest.facts) {
      if (fact.op === 'add') {
        db.prepare('INSERT INTO memory_facts (id, child_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
          randomId(),
          childId,
          fact.text,
          now,
          now,
        );
      } else if (fact.op === 'update') {
        db.prepare('UPDATE memory_facts SET text = ?, updated_at = ? WHERE id = ? AND child_id = ?').run(
          fact.text,
          now,
          fact.id,
          childId,
        );
      } else {
        db.prepare('DELETE FROM memory_facts WHERE id = ? AND child_id = ?').run(fact.id, childId);
      }
    }
    // The cap holds whatever the digest decided: what has not been touched for the longest time goes first.
    db.prepare(
      `DELETE FROM memory_facts WHERE child_id = ? AND id NOT IN
         (SELECT id FROM memory_facts WHERE child_id = ? ORDER BY updated_at DESC, seq DESC LIMIT ?)`,
    ).run(childId, childId, MAX_FACTS);

    // A thread that is still open keeps its date, so a worry runs out on time however often it is copied.
    const before = new Map(
      (
        db.prepare('SELECT text, created_at FROM memory_threads WHERE child_id = ?').all(childId) as {
          text: string;
          created_at: number;
        }[]
      ).map((row) => [row.text, row.created_at]),
    );
    db.prepare('DELETE FROM memory_threads WHERE child_id = ?').run(childId);
    for (const thread of digest.threads.slice(0, MAX_THREADS)) {
      db.prepare('INSERT INTO memory_threads (child_id, text, sensitive, created_at) VALUES (?, ?, ?, ?)').run(
        childId,
        thread.text,
        thread.sensitive ? 1 : 0,
        before.get(thread.text) ?? now,
      );
    }

    for (const { persona, note } of digest.notes) {
      db.prepare(
        `INSERT INTO relation_notes (child_id, persona, note, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (child_id, persona) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
      ).run(childId, persona, note, now);
    }
    return true;
  });
}

/**
 * Parents reset a child's memory (section 7.4): episodes, facts, threads and notes go. Sessions
 * that still wait for their digest count as done, so that nothing of them comes back afterwards.
 * The history in the child view stays; the director never reads past the running session.
 */
export function resetMemory(db: Db, childId: string, now: number): void {
  tx(db, () => {
    for (const table of ['episodes', 'memory_facts', 'memory_threads', 'relation_notes']) {
      db.prepare(`DELETE FROM ${table} WHERE child_id = ?`).run(childId);
    }
    db.prepare(
      'UPDATE play_sessions SET digested_at = ? WHERE child_id = ? AND ended_at IS NOT NULL AND digested_at IS NULL',
    ).run(now, childId);
    // A letter that waits for its answer and a story that is to go on lived in this memory. Stars stay.
    db.prepare('UPDATE quest_runs SET due = 0 WHERE child_id = ? AND due = 1').run(childId);
  });
}

/** Deletes what has run out (section 16.2). Verbatim text is purged by the room store. */
export function purgeMemory(db: Db, now: number): void {
  db.prepare('DELETE FROM memory_threads WHERE sensitive = 1 AND created_at <= ?').run(now - SENSITIVE_THREAD_TTL);
  db.prepare('DELETE FROM flags WHERE at < ?').run(now - FLAG_RETENTION);
  db.prepare(
    'UPDATE play_sessions SET parent_line = NULL, topics = NULL WHERE started_at < ? AND (parent_line IS NOT NULL OR topics IS NOT NULL)',
  ).run(now - TOPIC_LINE_RETENTION);
  db.prepare('DELETE FROM parent_actions WHERE at < ?').run(now - ACTION_LOG_RETENTION);
}

/* ----------------------------------------------------------------------- flags */

const GRAVITY: Record<AssessmentLevel, number> = { none: 0, mild: 1, serious: 2 };

export type Flag = {
  id: string;
  childId: string;
  at: number;
  level: Exclude<AssessmentLevel, 'none'>;
  topic: TopicId;
  homeRelated: boolean;
  paraphrase: string | null;
  /** The message of the child the note was written for. null: not known. */
  messageId: string | null;
  /** When a parent marked the note as seen. null: not yet. */
  seenAt: number | null;
};

export function addFlag(
  db: Db,
  flag: Omit<Flag, 'id' | 'messageId' | 'seenAt'> & { messageId?: string | null },
): string {
  const id = randomId();
  db.prepare(
    'INSERT INTO flags (id, child_id, at, level, topic, home_related, paraphrase, message_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    id,
    flag.childId,
    flag.at,
    flag.level,
    flag.topic,
    flag.homeRelated ? 1 : 0,
    flag.paraphrase,
    flag.messageId ?? null,
  );
  return id;
}

/**
 * Keeps what one reader made of a message of the child. With the second check there are two
 * readers, and a message still has one note: the graver of the two levels stands (section 10.1).
 * If either reader says that the worry concerns the home, the note is treated as one about the
 * home, which means that it loses its paraphrase (section 10.4).
 *
 * new: there was no note for the message. raised: there was a milder one, and parents who had
 * marked it as read see it as new again. kept: the note there was is at least as grave.
 */
export function noteFlag(db: Db, flag: Omit<Flag, 'id' | 'seenAt'>): 'new' | 'raised' | 'kept' {
  const before =
    flag.messageId === null
      ? undefined
      : (db
          .prepare('SELECT id, level, home_related FROM flags WHERE child_id = ? AND message_id = ?')
          .get(flag.childId, flag.messageId) as { id: string; level: Flag['level']; home_related: number } | undefined);
  if (!before) {
    addFlag(db, flag);
    return 'new';
  }
  const home = flag.homeRelated || before.home_related === 1;
  if (GRAVITY[flag.level] > GRAVITY[before.level]) {
    db.prepare(
      'UPDATE flags SET level = ?, topic = ?, home_related = ?, paraphrase = ?, seen_at = NULL WHERE id = ?',
    ).run(flag.level, flag.topic, home ? 1 : 0, home ? null : flag.paraphrase, before.id);
    return 'raised';
  }
  if (home && before.home_related !== 1) {
    db.prepare('UPDATE flags SET home_related = 1, paraphrase = NULL WHERE id = ?').run(before.id);
  }
  return 'kept';
}

/** The notes about a child, oldest first. */
export function listFlags(db: Db, childId: string): Flag[] {
  const rows = db
    .prepare(
      'SELECT id, child_id, at, level, topic, home_related, paraphrase, message_id, seen_at FROM flags WHERE child_id = ? ORDER BY at, rowid',
    )
    .all(childId) as {
    id: string;
    child_id: string;
    at: number;
    level: Flag['level'];
    topic: TopicId;
    home_related: number;
    paraphrase: string | null;
    message_id: string | null;
    seen_at: number | null;
  }[];
  return rows.map((row) => ({
    id: row.id,
    childId: row.child_id,
    at: row.at,
    level: row.level,
    topic: row.topic,
    homeRelated: row.home_related === 1,
    paraphrase: row.paraphrase,
    messageId: row.message_id,
    seenAt: row.seen_at,
  }));
}

/** How many notes about a child no parent has marked as seen, and how many of those are serious. */
export function openFlags(db: Db, childId: string): { open: number; serious: number } {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS open, COALESCE(SUM(level = 'serious'), 0) AS serious FROM flags WHERE child_id = ? AND seen_at IS NULL",
    )
    .get(childId) as { open: number; serious: number };
  return { open: row.open, serious: row.serious };
}

/** Marks every note about a child as seen. Returns how many were open. */
export function markFlagsSeen(db: Db, childId: string, now: number): number {
  const result = db.prepare('UPDATE flags SET seen_at = ? WHERE child_id = ? AND seen_at IS NULL').run(now, childId);
  return Number(result.changes);
}

/* ------------------------------------------------------------- parents' actions */

/** Notes who did what and when. The name is kept as it was, because the account may be removed later. */
export function logParentAction(
  db: Db,
  parentId: string,
  action: ParentActionKind,
  subject: string,
  now: number,
): void {
  const parent = db.prepare('SELECT display_name FROM parents WHERE id = ?').get(parentId) as
    | { display_name: string }
    | undefined;
  db.prepare('INSERT INTO parent_actions (at, parent_id, parent_name, action, subject) VALUES (?, ?, ?, ?, ?)').run(
    now,
    parentId,
    parent?.display_name ?? '',
    action,
    subject,
  );
}

/** The newest lines of the log, newest first. */
export function listParentActions(db: Db, limit = 100): ParentActionEntry[] {
  const rows = db
    .prepare('SELECT at, parent_name, action, subject FROM parent_actions ORDER BY seq DESC LIMIT ?')
    .all(limit) as { at: number; parent_name: string; action: ParentActionKind; subject: string }[];
  return rows.map((row) => ({ at: row.at, parentName: row.parent_name, action: row.action, subject: row.subject }));
}
