import {
  type Addressee,
  type DayBudget,
  DEFAULT_DAY_LIMIT,
  type Emoji,
  MAX_DAY_EXTRA,
  type ProviderId,
  type RoomMessage,
  type RoomReaction,
  VERBATIM_DAYS_DEFAULT,
} from '@plauderkiste/shared';
import type { Db } from './db.ts';
import { randomId } from './secrets.ts';

/** Data access for the room: sessions, verbatim text, usage, settings and stored provider keys. */

const DAY = 24 * 60 * 60_000;

/** How many months the tokens that were used are kept (section 16.2): a year to compare with, and the running month. */
export const USAGE_RETENTION_MONTHS = 13;

/* -------------------------------------------------------------------- settings */

export function getSetting<T>(db: Db, key: string): T | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? (JSON.parse(row.value) as T) : null;
}

export function setSetting(db: Db, key: string, value: unknown): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  ).run(key, JSON.stringify(value));
}

export function deleteSetting(db: Db, key: string): void {
  db.prepare('DELETE FROM settings WHERE key = ?').run(key);
}

/** The country whose helpline the child view shows after a serious worry (section 10.5). */
const HELPLINE_COUNTRY = 'helpline.country';

export const helplineCountry = (db: Db): string | null => getSetting<string>(db, HELPLINE_COUNTRY);

export function setHelplineCountry(db: Db, country: string | null): void {
  if (country === null) deleteSetting(db, HELPLINE_COUNTRY);
  else setSetting(db, HELPLINE_COUNTRY, country);
}

/* --------------------------------------------------------------- provider keys */

export function getSealedKey(db: Db, provider: ProviderId): Uint8Array | null {
  const row = db.prepare('SELECT sealed FROM provider_keys WHERE provider = ?').get(provider) as
    | { sealed: Uint8Array }
    | undefined;
  return row ? new Uint8Array(row.sealed) : null;
}

export function setSealedKey(db: Db, provider: ProviderId, sealed: Uint8Array, now: number): void {
  db.prepare(
    'INSERT INTO provider_keys (provider, sealed, updated_at) VALUES (?, ?, ?) ON CONFLICT (provider) DO UPDATE SET sealed = excluded.sealed, updated_at = excluded.updated_at',
  ).run(provider, sealed, now);
}

export function deleteSealedKey(db: Db, provider: ProviderId): boolean {
  return db.prepare('DELETE FROM provider_keys WHERE provider = ?').run(provider).changes > 0;
}

const VERBATIM_ON_SERIOUS = 'flags.verbatim_on_serious';
/** Whether a serious note shows parents what the child wrote (section 10.3). Off unless they switch it on. */
export const verbatimOnSerious = (db: Db): boolean => getSetting<boolean>(db, VERBATIM_ON_SERIOUS) === true;

export function setVerbatimOnSerious(db: Db, on: boolean): void {
  if (on) setSetting(db, VERBATIM_ON_SERIOUS, true);
  else deleteSetting(db, VERBATIM_ON_SERIOUS);
}

const SECOND_CHECK = 'flags.second_check';
/** Whether a second model call assesses every message of a child (section 10.1). Off unless parents switch it on. */
export const secondCheck = (db: Db): boolean => getSetting<boolean>(db, SECOND_CHECK) === true;

export function setSecondCheck(db: Db, on: boolean): void {
  if (on) setSetting(db, SECOND_CHECK, true);
  else deleteSetting(db, SECOND_CHECK);
}

const READ_ALOUD = 'room.read_aloud';
/** Whether speech bubbles carry the button that reads them aloud (section 15.4). On unless parents switch it off. */
export const readAloud = (db: Db): boolean => getSetting<boolean>(db, READ_ALOUD) !== false;

export function setReadAloud(db: Db, on: boolean): void {
  if (on) deleteSetting(db, READ_ALOUD);
  else setSetting(db, READ_ALOUD, false);
}

const VERBATIM_DAYS = 'verbatim.days';
/** How many days what was said in the room is kept word for word (section 16.2). */
export const verbatimDays = (db: Db): number => getSetting<number>(db, VERBATIM_DAYS) ?? VERBATIM_DAYS_DEFAULT;

export function setVerbatimDays(db: Db, days: number): void {
  if (days === VERBATIM_DAYS_DEFAULT) deleteSetting(db, VERBATIM_DAYS);
  else setSetting(db, VERBATIM_DAYS, days);
}

/* --------------------------------------------------------------- play sessions */

/** limit: the day's time was used up and the characters went to sleep (section 4.6). */
export type EndReason = 'left' | 'silence' | 'restart' | 'limit';

export function startPlaySession(db: Db, childId: string, now: number): string {
  const id = randomId();
  db.prepare('INSERT INTO play_sessions (id, child_id, started_at) VALUES (?, ?, ?)').run(id, childId, now);
  return id;
}

/** where: the place the session ended in and who was in the room, for the digest (section 7.2). */
export function endPlaySession(
  db: Db,
  id: string,
  reason: EndReason,
  now: number,
  where: { backdrop: string; cast: readonly string[] },
): void {
  db.prepare(
    'UPDATE play_sessions SET ended_at = ?, end_reason = ?, backdrop = ?, cast_ids = ? WHERE id = ? AND ended_at IS NULL',
  ).run(now, reason, where.backdrop, JSON.stringify(where.cast), id);
}

/**
 * Rooms live in memory. After a restart no session is running, whatever the table says. A session
 * that a crash left open ends with its last message and not with the restart: the hours in which
 * the server was down are not time in the room, and they must not use up the child's day.
 */
export function closeOpenSessions(db: Db, now: number): number {
  const result = db
    .prepare(
      `UPDATE play_sessions SET end_reason = 'restart', ended_at = MIN(?, MAX(started_at,
         COALESCE((SELECT MAX(at) FROM messages WHERE messages.session_id = play_sessions.id), started_at)))
       WHERE ended_at IS NULL`,
    )
    .run(now);
  return Number(result.changes);
}

/** When the child was last in the room before the given session, or null on the first visit. */
export function previousSessionEnd(db: Db, childId: string, sessionId: string): number | null {
  const row = db
    .prepare(
      'SELECT MAX(COALESCE(ended_at, started_at)) AS at FROM play_sessions WHERE child_id = ? AND id <> ? AND started_at <= (SELECT started_at FROM play_sessions WHERE id = ?)',
    )
    .get(childId, sessionId, sessionId) as { at: number | null };
  return row.at;
}

export type Visit = { id: string; startedAt: number; endedAt: number | null; parentLine: string | null };

/** The newest visits of a child, newest first. */
export function listVisits(db: Db, childId: string, limit: number): Visit[] {
  const rows = db
    .prepare(
      'SELECT id, started_at, ended_at, parent_line FROM play_sessions WHERE child_id = ? ORDER BY started_at DESC, rowid DESC LIMIT ?',
    )
    .all(childId, limit) as { id: string; started_at: number; ended_at: number | null; parent_line: string | null }[];
  return rows.map((row) => ({
    id: row.id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    parentLine: row.parent_line,
  }));
}

/**
 * The milliseconds a child spent in the room from a moment on. A visit that is running counts up
 * to now, and one that began earlier counts from that moment.
 */
export function timeInRoomSince(db: Db, childId: string, since: number, now: number): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(MAX(0, COALESCE(ended_at, ?) - MAX(started_at, ?))), 0) AS ms
       FROM play_sessions WHERE child_id = ? AND COALESCE(ended_at, ?) > ?`,
    )
    .get(now, since, childId, now, since) as { ms: number };
  return row.ms;
}

/** The first moment of the local calendar day, because the daily limit follows the household's clock (TZ). */
export function startOfLocalDay(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/* ------------------------------------------------------------------ daily limit */

/**
 * How long a child may be in the room today (section 4.6). limit: the daily limit in minutes, null
 * if the parents set none. extra: what they added for today. Yesterday's extra is worth nothing.
 */
export function dayLimit(db: Db, childId: string, now: number): { limit: number | null; extra: number } {
  const row = db
    .prepare('SELECT day_limit, extra_day, extra_minutes FROM room_setups WHERE child_id = ?')
    .get(childId) as { day_limit: number | null; extra_day: string | null; extra_minutes: number } | undefined;
  if (!row) return { limit: DEFAULT_DAY_LIMIT, extra: 0 };
  return { limit: row.day_limit, extra: row.extra_day === localDay(now) ? row.extra_minutes : 0 };
}

export function setDayLimit(db: Db, childId: string, minutes: number | null): void {
  db.prepare(
    `INSERT INTO room_setups (child_id, day_limit) VALUES (?, ?)
     ON CONFLICT (child_id) DO UPDATE SET day_limit = excluded.day_limit`,
  ).run(childId, minutes);
}

/** Adds minutes to the day that is running, up to MAX_DAY_EXTRA in all. Returns what the day has now. */
export function extendDay(db: Db, childId: string, minutes: number, now: number): number {
  const extra = Math.min(dayLimit(db, childId, now).extra + minutes, MAX_DAY_EXTRA);
  db.prepare(
    `INSERT INTO room_setups (child_id, extra_day, extra_minutes) VALUES (?, ?, ?)
     ON CONFLICT (child_id) DO UPDATE SET extra_day = excluded.extra_day, extra_minutes = excluded.extra_minutes`,
  ).run(childId, localDay(now), extra);
  return extra;
}

/**
 * The milliseconds of today that are left to a child, counted against every visit of the day, the
 * running one included. Zero or less: the room sleeps. null: there is no limit.
 */
export function timeLeftToday(db: Db, childId: string, now: number): number | null {
  const { limit, extra } = dayLimit(db, childId, now);
  if (limit === null) return null;
  return (limit + extra) * 60_000 - timeInRoomSince(db, childId, startOfLocalDay(now), now);
}

/** What the parent area shows of a child's day, in whole minutes. */
export function dayBudget(db: Db, childId: string, now: number): DayBudget {
  const used = Math.floor(timeInRoomSince(db, childId, startOfLocalDay(now), now) / 60_000);
  return { ...dayLimit(db, childId, now), used };
}

/** The child has been told once that the characters tell the parents about big worries (section 10.3). */
export function isIntroduced(db: Db, childId: string): boolean {
  const row = db.prepare('SELECT introduced_at FROM children WHERE id = ?').get(childId) as
    | { introduced_at: number | null }
    | undefined;
  return row?.introduced_at != null;
}

export function markIntroduced(db: Db, childId: string, now: number): void {
  db.prepare('UPDATE children SET introduced_at = ? WHERE id = ? AND introduced_at IS NULL').run(now, childId);
}

/**
 * The child knows the room (section 4.8): it has sat through the greeting of a first visit, or it has
 * written in a visit. A child that writes into the greeting never sees the end of it and is no less at
 * home. Where the wording of a visit is gone already, the summary of the visit stands for it.
 */
export function hasVisited(db: Db, childId: string): boolean {
  if (isIntroduced(db, childId)) return true;
  const row = db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM messages WHERE child_id = :child AND author = 'child')
           OR EXISTS (SELECT 1 FROM episodes WHERE child_id = :child) AS visited`,
    )
    .get({ child: childId }) as { visited: number };
  return row.visited === 1;
}

/* -------------------------------------------------------------- place and cast */

export type RoomSetup = {
  /** null until the child has chosen a place. */
  backdrop: string | null;
  /** null until the child has chosen a cast, or the parents' exclusions changed it. */
  cast: string[] | null;
  excluded: string[];
  boardOpenedAt: number | null;
  boardPointedAt: number | null;
};

function idList(json: string | null): string[] | null {
  if (json === null) return null;
  const value: unknown = JSON.parse(json);
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : null;
}

export function getRoomSetup(db: Db, childId: string): RoomSetup {
  const row = db
    .prepare(
      'SELECT backdrop, cast_ids, excluded_ids, board_opened_at, board_pointed_at FROM room_setups WHERE child_id = ?',
    )
    .get(childId) as
    | {
        backdrop: string | null;
        cast_ids: string | null;
        excluded_ids: string;
        board_opened_at: number | null;
        board_pointed_at: number | null;
      }
    | undefined;
  if (!row) return { backdrop: null, cast: null, excluded: [], boardOpenedAt: null, boardPointedAt: null };
  return {
    backdrop: row.backdrop,
    cast: idList(row.cast_ids),
    excluded: idList(row.excluded_ids) ?? [],
    boardOpenedAt: row.board_opened_at,
    boardPointedAt: row.board_pointed_at,
  };
}

/** What the child chose on the picture board. */
export function saveRoomChoice(db: Db, childId: string, backdrop: string, cast: readonly string[]): void {
  db.prepare(
    `INSERT INTO room_setups (child_id, backdrop, cast_ids) VALUES (?, ?, ?)
     ON CONFLICT (child_id) DO UPDATE SET backdrop = excluded.backdrop, cast_ids = excluded.cast_ids`,
  ).run(childId, backdrop, JSON.stringify(cast));
}

/** What the parents excluded, together with the cast that is left in the room afterwards. */
export function saveExclusions(db: Db, childId: string, excluded: readonly string[], cast: readonly string[]): void {
  db.prepare(
    `INSERT INTO room_setups (child_id, excluded_ids, cast_ids) VALUES (?, ?, ?)
     ON CONFLICT (child_id) DO UPDATE SET excluded_ids = excluded.excluded_ids, cast_ids = excluded.cast_ids`,
  ).run(childId, JSON.stringify(excluded), JSON.stringify(cast));
}

function stampOnce(db: Db, childId: string, column: 'board_opened_at' | 'board_pointed_at', now: number): void {
  db.prepare(
    `INSERT INTO room_setups (child_id, ${column}) VALUES (?, ?)
     ON CONFLICT (child_id) DO UPDATE SET ${column} = COALESCE(${column}, excluded.${column})`,
  ).run(childId, now);
}

export const markBoardOpened = (db: Db, childId: string, now: number) => stampOnce(db, childId, 'board_opened_at', now);
export const markBoardPointed = (db: Db, childId: string, now: number) =>
  stampOnce(db, childId, 'board_pointed_at', now);

/** When the child last met each occasion of a place. An occasion that is missing was never met. */
export function occasionsMet(db: Db, childId: string, backdrop: string): Map<string, number> {
  const rows = db
    .prepare('SELECT occasion, at FROM occasions_met WHERE child_id = ? AND backdrop = ?')
    .all(childId, backdrop) as { occasion: string; at: number }[];
  return new Map(rows.map((row) => [row.occasion, row.at]));
}

export function markOccasion(db: Db, childId: string, backdrop: string, occasion: string, now: number): void {
  db.prepare(
    `INSERT INTO occasions_met (child_id, backdrop, occasion, at) VALUES (?, ?, ?, ?)
     ON CONFLICT (child_id, backdrop, occasion) DO UPDATE SET at = excluded.at`,
  ).run(childId, backdrop, occasion, now);
}

/* -------------------------------------------------------------------- messages */

type MessageRow = { id: string; at: number; author: string; text: string; addressee: string | null };

export function addMessage(
  db: Db,
  input: { childId: string; sessionId: string; at: number; author: string; text: string; to: Addressee },
): RoomMessage {
  const id = randomId();
  db.prepare(
    'INSERT INTO messages (id, child_id, session_id, at, author, text, addressee) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(id, input.childId, input.sessionId, input.at, input.author, input.text, input.to);
  return { id, at: input.at, author: input.author, text: input.text, to: input.to, reactions: [] };
}

/** The newest messages of a child in chronological order, each with its reactions. */
export function history(db: Db, childId: string, limit: number): RoomMessage[] {
  const rows = db
    .prepare(
      'SELECT id, at, author, text, addressee FROM (SELECT * FROM messages WHERE child_id = ? ORDER BY seq DESC LIMIT ?) ORDER BY seq',
    )
    .all(childId, limit) as MessageRow[];
  if (rows.length === 0) return [];
  const reactions = db
    .prepare(
      `SELECT message_id, author, emoji FROM message_reactions
       WHERE message_id IN (SELECT id FROM messages WHERE child_id = ? ORDER BY seq DESC LIMIT ?) ORDER BY at`,
    )
    .all(childId, limit) as { message_id: string; author: string; emoji: string }[];
  const byMessage = new Map<string, RoomReaction[]>();
  for (const row of reactions) {
    const list = byMessage.get(row.message_id) ?? [];
    list.push({ by: row.author, emoji: row.emoji as Emoji });
    byMessage.set(row.message_id, list);
  }
  return rows.map((row) => ({
    id: row.id,
    at: row.at,
    author: row.author,
    text: row.text,
    to: row.addressee,
    reactions: byMessage.get(row.id) ?? [],
  }));
}

export function countMessages(db: Db, childId: string): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM messages WHERE child_id = ?').get(childId) as { n: number }).n;
}

export function findMessage(db: Db, id: string): { childId: string; author: string; text: string } | null {
  const row = db.prepare('SELECT child_id, author, text FROM messages WHERE id = ?').get(id) as
    | { child_id: string; author: string; text: string }
    | undefined;
  return row ? { childId: row.child_id, author: row.author, text: row.text } : null;
}

/** Sets, replaces or (with null) removes the one reaction an author has on a message. */
export function setReaction(db: Db, messageId: string, author: string, emoji: Emoji | null, now: number): void {
  if (emoji === null) {
    db.prepare('DELETE FROM message_reactions WHERE message_id = ? AND author = ?').run(messageId, author);
    return;
  }
  db.prepare(
    'INSERT INTO message_reactions (message_id, author, emoji, at) VALUES (?, ?, ?, ?) ON CONFLICT (message_id, author) DO UPDATE SET emoji = excluded.emoji, at = excluded.at',
  ).run(messageId, author, emoji, now);
}

/**
 * Deletes the wording that has run out (section 16.2). With zero days nothing outlasts its visit:
 * the lines go as soon as the visit is over and its digest is written, or given up on. A running
 * visit keeps its lines, because the room shows them and the director reads them.
 */
export function purgeVerbatim(db: Db, now: number): number {
  const days = verbatimDays(db);
  const result =
    days === 0
      ? db
          .prepare(
            'DELETE FROM messages WHERE session_id IN (SELECT id FROM play_sessions WHERE ended_at IS NOT NULL AND digested_at IS NOT NULL)',
          )
          .run()
      : db.prepare('DELETE FROM messages WHERE at < ?').run(now - days * DAY);
  return Number(result.changes);
}

/* ----------------------------------------------------------------------- usage */

export type UsageEntry = {
  day: string;
  childId: string | null;
  task: string;
  provider: string;
  model: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  estimated: boolean;
};

/** The local calendar day, because the cost overview and the daily limit follow the household's clock (TZ). */
export function localDay(now: number): string {
  const date = new Date(now);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addUsage(db: Db, entry: UsageEntry): void {
  db.prepare(
    `INSERT INTO usage (day, child_id, task, provider, model, calls, estimated_calls, input_tokens, cached_input_tokens, output_tokens)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
     ON CONFLICT (day, child_id, task, provider, model) DO UPDATE SET
       calls = calls + 1,
       estimated_calls = estimated_calls + excluded.estimated_calls,
       input_tokens = input_tokens + excluded.input_tokens,
       cached_input_tokens = cached_input_tokens + excluded.cached_input_tokens,
       output_tokens = output_tokens + excluded.output_tokens`,
  ).run(
    entry.day,
    entry.childId ?? '',
    entry.task,
    entry.provider,
    entry.model,
    entry.estimated ? 1 : 0,
    entry.inputTokens,
    entry.cachedInputTokens,
    entry.outputTokens,
  );
}

/**
 * Deleting a profile removes everything tied to it. The tokens it used still count towards the
 * household's cost, so they move to the bucket without a child instead of vanishing.
 */
export function detachUsage(db: Db, childId: string): void {
  db.prepare(
    `INSERT INTO usage (day, child_id, task, provider, model, calls, estimated_calls, input_tokens, cached_input_tokens, output_tokens)
     SELECT day, '', task, provider, model, calls, estimated_calls, input_tokens, cached_input_tokens, output_tokens
     FROM usage WHERE child_id = ?
     ON CONFLICT (day, child_id, task, provider, model) DO UPDATE SET
       calls = calls + excluded.calls,
       estimated_calls = estimated_calls + excluded.estimated_calls,
       input_tokens = input_tokens + excluded.input_tokens,
       cached_input_tokens = cached_input_tokens + excluded.cached_input_tokens,
       output_tokens = output_tokens + excluded.output_tokens`,
  ).run(childId);
  db.prepare('DELETE FROM usage WHERE child_id = ?').run(childId);
}

/** Deletes the tokens of days that are more than thirteen months back (section 16.2). */
export function purgeUsage(db: Db, now: number): number {
  const date = new Date(now);
  date.setMonth(date.getMonth() - USAGE_RETENTION_MONTHS);
  return Number(db.prepare('DELETE FROM usage WHERE day < ?').run(localDay(date.getTime())).changes);
}

/* --------------------------------------------------------------------- notices */

export type NoticeKind = 'provider-failing';

/** One notice per kind: a repeated failure moves its time forward instead of piling up. */
export function putNotice(db: Db, kind: NoticeKind, detail: string, now: number): void {
  db.prepare(
    'INSERT INTO notices (kind, at, detail) VALUES (?, ?, ?) ON CONFLICT (kind) DO UPDATE SET at = excluded.at, detail = excluded.detail',
  ).run(kind, now, detail);
}

export function listNotices(db: Db): { kind: NoticeKind; at: number; detail: string }[] {
  return db.prepare('SELECT kind, at, detail FROM notices ORDER BY at DESC').all() as {
    kind: NoticeKind;
    at: number;
    detail: string;
  }[];
}

export function deleteNotice(db: Db, kind: string): boolean {
  return db.prepare('DELETE FROM notices WHERE kind = ?').run(kind).changes > 0;
}
