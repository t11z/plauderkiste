import type { Addressee, Emoji, ProviderId, RoomMessage, RoomReaction } from '@plauderkiste/shared';
import type { Db } from './db.ts';
import { randomId } from './secrets.ts';

/** Data access for the room: sessions, verbatim text, usage, settings and stored provider keys. */

const DAY = 24 * 60 * 60_000;

/** Verbatim text is kept this long. The setting for parents (0 to 90 days) follows with the parent area. */
export const VERBATIM_RETENTION = 30 * DAY;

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

/* --------------------------------------------------------------- play sessions */

export type EndReason = 'left' | 'silence' | 'restart';

export function startPlaySession(db: Db, childId: string, now: number): string {
  const id = randomId();
  db.prepare('INSERT INTO play_sessions (id, child_id, started_at) VALUES (?, ?, ?)').run(id, childId, now);
  return id;
}

export function endPlaySession(db: Db, id: string, reason: EndReason, now: number): void {
  db.prepare('UPDATE play_sessions SET ended_at = ?, end_reason = ? WHERE id = ? AND ended_at IS NULL').run(
    now,
    reason,
    id,
  );
}

/** Rooms live in memory. After a restart no session is running, whatever the table says. */
export function closeOpenSessions(db: Db, now: number): number {
  const result = db
    .prepare("UPDATE play_sessions SET ended_at = ?, end_reason = 'restart' WHERE ended_at IS NULL")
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

export function isIntroduced(db: Db, childId: string): boolean {
  const row = db.prepare('SELECT introduced_at FROM children WHERE id = ?').get(childId) as
    | { introduced_at: number | null }
    | undefined;
  return row?.introduced_at != null;
}

export function markIntroduced(db: Db, childId: string, now: number): void {
  db.prepare('UPDATE children SET introduced_at = ? WHERE id = ? AND introduced_at IS NULL').run(now, childId);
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

export function purgeVerbatim(db: Db, now: number): number {
  const result = db.prepare('DELETE FROM messages WHERE at < ?').run(now - VERBATIM_RETENTION);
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
