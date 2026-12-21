import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export const DB_FILE = 'plauderkiste.sqlite';

export function openDb(file: string): Db {
  const db = new DatabaseSync(file);
  db.exec(
    'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;',
  );
  return db;
}

/** Runs fn in one write transaction. One process and one writer, so IMMEDIATE never waits for long. */
export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Forward-only migrations. The position in this list is the schema version. Never edit a released entry. */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE parents (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    webauthn_user_id TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE passkeys (
    id TEXT PRIMARY KEY,
    parent_id TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
    public_key BLOB NOT NULL,
    counter INTEGER NOT NULL,
    transports TEXT,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER
  ) STRICT;
  CREATE INDEX passkeys_parent ON passkeys(parent_id);

  CREATE TABLE children (
    id TEXT PRIMARY KEY,
    nickname TEXT NOT NULL,
    address TEXT NOT NULL CHECK (address IN ('feminine', 'masculine', 'neutral')),
    avatar TEXT NOT NULL,
    language TEXT NOT NULL,
    reading_level INTEGER NOT NULL CHECK (reading_level BETWEEN 1 AND 3),
    created_at INTEGER NOT NULL
  ) STRICT;

  -- Session identifiers are stored as hashes only. public_id is what the parent area shows and revokes.
  CREATE TABLE sessions (
    id_hash TEXT PRIMARY KEY,
    public_id TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('parent', 'device')),
    parent_id TEXT REFERENCES parents(id) ON DELETE CASCADE,
    label TEXT,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE device_profiles (
    session_hash TEXT NOT NULL REFERENCES sessions(id_hash) ON DELETE CASCADE,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    PRIMARY KEY (session_hash, child_id)
  ) STRICT;

  -- One-time secrets: setup codes, invitations, pairing codes and pending passkey ceremonies.
  CREATE TABLE tokens (
    hash TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('setup', 'invite', 'pair', 'flow')),
    payload TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER
  ) STRICT;
  `,
  `
  -- Set once the characters have introduced themselves and said that they tell the parents about big worries.
  ALTER TABLE children ADD COLUMN introduced_at INTEGER;

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) STRICT;

  -- API keys entered in the parent area, encrypted with the instance key. Never sent back to a browser.
  CREATE TABLE provider_keys (
    provider TEXT PRIMARY KEY,
    sealed BLOB NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE play_sessions (
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    end_reason TEXT CHECK (end_reason IN ('left', 'silence', 'restart'))
  ) STRICT;
  CREATE INDEX play_sessions_child ON play_sessions(child_id, started_at);

  -- Verbatim text. Only what was actually shown in the room is stored. seq gives the order.
  CREATE TABLE messages (
    seq INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL REFERENCES play_sessions(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    author TEXT NOT NULL,
    text TEXT NOT NULL,
    addressee TEXT
  ) STRICT;
  CREATE INDEX messages_child ON messages(child_id, seq);
  CREATE INDEX messages_at ON messages(at);

  CREATE TABLE message_reactions (
    message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    author TEXT NOT NULL,
    emoji TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (message_id, author)
  ) STRICT;

  -- Tokens per day, child, task, provider and model. child_id is '' for calls that belong to no child.
  CREATE TABLE usage (
    day TEXT NOT NULL,
    child_id TEXT NOT NULL,
    task TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    calls INTEGER NOT NULL,
    estimated_calls INTEGER NOT NULL,
    input_tokens INTEGER NOT NULL,
    cached_input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    PRIMARY KEY (day, child_id, task, provider, model)
  ) STRICT;

  -- System messages for the parent area. They carry a technical reason and never conversation content.
  CREATE TABLE notices (
    kind TEXT PRIMARY KEY,
    at INTEGER NOT NULL,
    detail TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- Where a child's room plays and who is in it (the child's choice), and whom the parents excluded.
  -- No row, or NULL in backdrop and cast_ids: the child has not chosen yet. The lists are JSON arrays of identifiers.
  CREATE TABLE room_setups (
    child_id TEXT PRIMARY KEY REFERENCES children(id) ON DELETE CASCADE,
    backdrop TEXT,
    cast_ids TEXT,
    excluded_ids TEXT NOT NULL DEFAULT '[]',
    -- When the child first opened the picture board, and when a character pointed to the signpost.
    board_opened_at INTEGER,
    board_pointed_at INTEGER
  ) STRICT;

  -- Which occasions of a place a child has met and when last, so that the draw brings variety.
  CREATE TABLE occasions_met (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    backdrop TEXT NOT NULL,
    occasion TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (child_id, backdrop, occasion)
  ) STRICT;
  `,
  `
  -- The digest at the end of a session. digested_at: the summary was made, or given up on after digest_attempts tries.
  -- parent_line and topics are for the parents' log: one sentence about the topics, never content or quotes.
  -- backdrop and cast_ids: where the session ended and who was in the room, for the summary.
  ALTER TABLE play_sessions ADD COLUMN digested_at INTEGER;
  ALTER TABLE play_sessions ADD COLUMN digest_attempts INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE play_sessions ADD COLUMN parent_line TEXT;
  ALTER TABLE play_sessions ADD COLUMN topics TEXT;
  ALTER TABLE play_sessions ADD COLUMN backdrop TEXT;
  ALTER TABLE play_sessions ADD COLUMN cast_ids TEXT;

  -- Memory, layer two: a short summary per session, with the place it happened in.
  CREATE TABLE episodes (
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    backdrop TEXT NOT NULL,
    text TEXT NOT NULL
  ) STRICT;
  CREATE INDEX episodes_child ON episodes(child_id, at);

  -- Memory, layer three: short statements about the child, things still open, and a note per character.
  -- seq keeps the order in which statements were written down: one digest stores several at the same moment.
  CREATE TABLE memory_facts (
    seq INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX memory_facts_child ON memory_facts(child_id, seq);

  -- sensitive: a worry, kept without details and only for a short time.
  CREATE TABLE memory_threads (
    seq INTEGER PRIMARY KEY,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    sensitive INTEGER NOT NULL CHECK (sensitive IN (0, 1)),
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX memory_threads_child ON memory_threads(child_id, created_at, seq);

  CREATE TABLE relation_notes (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    persona TEXT NOT NULL,
    note TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (child_id, persona)
  ) STRICT;

  -- What the director assessed as a worry. paraphrase is one sentence of the model without a quote, and only
  -- for a serious flag that does not concern the home.
  CREATE TABLE flags (
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('mild', 'serious')),
    topic TEXT NOT NULL,
    home_related INTEGER NOT NULL CHECK (home_related IN (0, 1)),
    paraphrase TEXT
  ) STRICT;
  CREATE INDEX flags_child ON flags(child_id, at);
  CREATE INDEX flags_at ON flags(at);

  -- Actions of parents that have consequences, with time and account. subject names what was acted on,
  -- as it was called at the time: the profile may be gone afterwards.
  CREATE TABLE parent_actions (
    seq INTEGER PRIMARY KEY,
    at INTEGER NOT NULL,
    parent_id TEXT NOT NULL,
    parent_name TEXT NOT NULL,
    action TEXT NOT NULL,
    subject TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- The kinds of quests the parents switched off for a child. A JSON array like excluded_ids.
  ALTER TABLE room_setups ADD COLUMN quest_types_off TEXT NOT NULL DEFAULT '[]';

  -- One row per quest that the server drew for a child, from the draw to its end. No text of the child is kept:
  -- params holds what the catalogue contributed (the variant, the words to type, the questions), chars a count.
  -- state: drawn, offered and active are open. completed carries stars. declined and ignored let the quest rest.
  -- dropped ended without the child's doing. due: something is still to come on a later day.
  -- The stars a child has are the sum over its completed runs, so rows are never purged.
  CREATE TABLE quest_runs (
    seq INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL,
    quest TEXT NOT NULL,
    host TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('drawn', 'offered', 'active', 'completed', 'declined', 'ignored', 'dropped')),
    params TEXT NOT NULL DEFAULT '{}',
    contributions INTEGER NOT NULL DEFAULT 0,
    chars INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    score INTEGER NOT NULL DEFAULT 0,
    misses INTEGER NOT NULL DEFAULT 0,
    stars INTEGER CHECK (stars IS NULL OR stars BETWEEN 1 AND 3),
    due INTEGER NOT NULL DEFAULT 0 CHECK (due IN (0, 1)),
    drawn_at INTEGER NOT NULL,
    ended_at INTEGER
  ) STRICT;
  CREATE INDEX quest_runs_child ON quest_runs(child_id, seq);
  `,
  `
  -- What a child bought with stars (specification section 8.4). kind: a thing of the star shop, or a backdrop.
  -- ref: its identifier in the shipped content. price: the stars paid, as the price stood on that day.
  -- used_by: 'room' for a decoration that is out, the identifier of the character that wears an accessory,
  -- NULL for whatever is put away, for stickers and for backdrops.
  -- The stars a child has to spend are those of its completed quests minus the prices in this table.
  CREATE TABLE unlocks (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('thing', 'backdrop')),
    ref TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    bought_at INTEGER NOT NULL,
    used_by TEXT,
    PRIMARY KEY (child_id, kind, ref)
  ) STRICT;
  `,
  `
  -- Typing measurement (specification section 9). Sums only: no row says in which order or at what
  -- moment a key was pressed. week: the Monday a week begins on, as a local date (2026-12-14).

  -- One row per child and week. messages: messages typed on a physical keyboard. soft: characters
  -- from an on-screen keyboard, which count towards nothing. target_chars, target_errors: the words
  -- to type whose text is known (magic spell, tongue twister), and how many characters of the
  -- first try differed from them.
  CREATE TABLE typing_weeks (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    week TEXT NOT NULL,
    strokes INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0,
    active_ms INTEGER NOT NULL DEFAULT 0,
    messages INTEGER NOT NULL DEFAULT 0,
    soft INTEGER NOT NULL DEFAULT 0,
    target_chars INTEGER NOT NULL DEFAULT 0,
    target_errors INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (child_id, week)
  ) STRICT;

  -- One row per child, week, physical key and character. ms: the time it took to get to the key,
  -- summed over the timed keystrokes. undone: deleted again with the very next keystroke.
  CREATE TABLE key_stats (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    week TEXT NOT NULL,
    code TEXT NOT NULL,
    char TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    ms INTEGER NOT NULL DEFAULT 0,
    timed INTEGER NOT NULL DEFAULT 0,
    undone INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (child_id, week, code, char)
  ) STRICT;

  -- A milestone counts the messages in which the child used a kind of character, and is reached
  -- when there are enough of them.
  CREATE TABLE typing_milestones (
    child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('capitals', 'punctuation', 'special', 'digits')),
    messages INTEGER NOT NULL DEFAULT 0,
    reached_at INTEGER,
    PRIMARY KEY (child_id, kind)
  ) STRICT;

  ALTER TABLE play_sessions ADD COLUMN typed_strokes INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE play_sessions ADD COLUMN typed_deleted INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE play_sessions ADD COLUMN typed_ms INTEGER NOT NULL DEFAULT 0;
  `,
  `
  -- The parent area shows the notes about worries (specification sections 10.3 and 11.1).
  -- seen_at: when a parent marked the note as seen. message_id: the message of the child the note was
  -- written for. It is no foreign key: the message goes when its retention ends, the note stays longer.
  -- Nothing reads it but the switch that shows parents the wording of a serious note.
  ALTER TABLE flags ADD COLUMN seen_at INTEGER;
  ALTER TABLE flags ADD COLUMN message_id TEXT;
  `,
  `
  -- The daily limit of a child in minutes (specification section 4.6). NULL: the parents set none.
  -- A child without a row here has the default, like a row that was never touched.
  ALTER TABLE room_setups ADD COLUMN day_limit INTEGER DEFAULT 30;
  -- What the parents added to one day: the local date it belongs to, and the minutes.
  ALTER TABLE room_setups ADD COLUMN extra_day TEXT;
  ALTER TABLE room_setups ADD COLUMN extra_minutes INTEGER NOT NULL DEFAULT 0;

  -- A visit can end because the day's time is used up. The reasons are a CHECK on the column, which
  -- SQLite cannot change in place, and rebuilding the table would take the messages with it. So the
  -- column is replaced: a new one with the longer list takes the values over and then the old name.
  ALTER TABLE play_sessions ADD COLUMN ended_by TEXT CHECK (ended_by IN ('left', 'silence', 'restart', 'limit'));
  UPDATE play_sessions SET ended_by = end_reason;
  ALTER TABLE play_sessions DROP COLUMN end_reason;
  ALTER TABLE play_sessions RENAME COLUMN ended_by TO end_reason;
  `,
];

export function schemaVersion(db: Db): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  return row.user_version;
}

export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;

/** Writes a consistent copy of the running database. Safe while the server is serving requests. */
export function backupTo(db: Db, file: string): void {
  db.prepare('VACUUM INTO ?').run(file);
}

export function backupName(prefix: string, now: number): string {
  const stamp = new Date(now)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  return `${prefix}-${stamp}.sqlite`;
}

/**
 * Applies pending migrations. If the database already holds data, a backup is written first,
 * because migrations only go forward. The list is a parameter so tests can simulate a later release.
 */
export function migrate(
  db: Db,
  options: { backupDir?: string; now?: number; migrations?: readonly string[] } = {},
): { from: number; to: number; backup: string | null } {
  const migrations = options.migrations ?? MIGRATIONS;
  const from = schemaVersion(db);
  if (from > migrations.length) {
    throw new Error(
      `The database has schema version ${from}, this release only knows ${migrations.length}. Use a newer image.`,
    );
  }
  let backup: string | null = null;
  if (from > 0 && from < migrations.length && options.backupDir) {
    mkdirSync(options.backupDir, { recursive: true });
    backup = join(options.backupDir, backupName(`before-schema-${from + 1}`, options.now ?? Date.now()));
    backupTo(db, backup);
  }
  migrations.slice(from).forEach((sql, index) => {
    tx(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${from + index + 1}`);
    });
  });
  return { from, to: migrations.length, backup };
}
