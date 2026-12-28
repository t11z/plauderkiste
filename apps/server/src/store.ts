import type {
  Child,
  ChildInput,
  DeviceSummary,
  ParentSummary,
  PasskeySummary,
  ProfileCard,
} from '@plauderkiste/shared';
import type { Db } from './db.ts';
import { humanCode, normalizeCode, randomId, randomToken, sha256 } from './secrets.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const TOKEN_TTL = 15 * MINUTE;
export const FLOW_TTL = 10 * MINUTE;
export const PARENT_IDLE_TTL = 10 * MINUTE;
export const DEVICE_TTL = 400 * DAY;

/* ------------------------------------------------------------ one-time tokens */

export type TokenKind = 'setup' | 'invite' | 'pair' | 'flow';

const tokenHash = (kind: TokenKind, secret: string) => sha256(`${kind}:${secret}`);

export function createToken(
  db: Db,
  kind: TokenKind,
  secret: string,
  payload: unknown,
  ttl: number | null,
  now: number,
): void {
  db.prepare('INSERT INTO tokens (hash, kind, payload, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').run(
    tokenHash(kind, secret),
    kind,
    JSON.stringify(payload),
    now,
    ttl === null ? null : now + ttl,
  );
}

export function peekToken<T>(db: Db, kind: TokenKind, secret: string, now: number): T | null {
  const row = db
    .prepare('SELECT payload FROM tokens WHERE hash = ? AND kind = ? AND (expires_at IS NULL OR expires_at > ?)')
    .get(tokenHash(kind, secret), kind, now) as { payload: string } | undefined;
  return row ? (JSON.parse(row.payload) as T) : null;
}

/** Returns the payload and deletes the token, so it works exactly once. */
export function consumeToken<T>(db: Db, kind: TokenKind, secret: string, now: number): T | null {
  const payload = peekToken<T>(db, kind, secret, now);
  if (payload !== null) db.prepare('DELETE FROM tokens WHERE hash = ?').run(tokenHash(kind, secret));
  return payload;
}

export function purgeExpired(db: Db, now: number): void {
  db.prepare('DELETE FROM tokens WHERE expires_at IS NOT NULL AND expires_at <= ?').run(now);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
}

/* ---------------------------------------------------------------- setup codes */

/**
 * As long as no parent account exists, every start creates a fresh setup code and drops older ones.
 * Returns null once the instance has been set up.
 */
export function issueFirstSetupCode(db: Db, now: number): string | null {
  if (countParents(db) > 0) return null;
  db.prepare("DELETE FROM tokens WHERE kind = 'setup'").run();
  const code = humanCode(3);
  createToken(db, 'setup', code, {}, null, now);
  return code;
}

/** Recovery: a code that lets whoever operates the container create a new parent account. */
export function issueRecoveryCode(db: Db, now: number): string {
  const code = humanCode(3);
  createToken(db, 'setup', code, {}, TOKEN_TTL, now);
  return code;
}

export function isSetupCodeValid(db: Db, input: string, now: number): boolean {
  return peekToken(db, 'setup', normalizeCode(input), now) !== null;
}

/** Uses up the given code and removes every other setup code as well. */
export function consumeSetupCode(db: Db, input: string, now: number): boolean {
  const ok = consumeToken(db, 'setup', normalizeCode(input), now) !== null;
  if (ok) db.prepare("DELETE FROM tokens WHERE kind = 'setup'").run();
  return ok;
}

/* -------------------------------------------------------- parents and passkeys */

export type StoredPasskey = {
  id: string;
  parentId: string;
  publicKey: Uint8Array;
  counter: number;
  transports: string[];
};

export function countParents(db: Db): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM parents').get() as { n: number }).n;
}

export function createParent(db: Db, input: { displayName: string; webauthnUserId: string }, now: number): string {
  const id = randomId();
  db.prepare('INSERT INTO parents (id, display_name, webauthn_user_id, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    input.displayName,
    input.webauthnUserId,
    now,
  );
  return id;
}

export function findParent(db: Db, id: string): { id: string; displayName: string; webauthnUserId: string } | null {
  const row = db.prepare('SELECT id, display_name, webauthn_user_id FROM parents WHERE id = ?').get(id) as
    | { id: string; display_name: string; webauthn_user_id: string }
    | undefined;
  return row ? { id: row.id, displayName: row.display_name, webauthnUserId: row.webauthn_user_id } : null;
}

export function listParents(db: Db, youId: string): ParentSummary[] {
  const rows = db
    .prepare(
      `SELECT p.id, p.display_name, (SELECT COUNT(*) FROM passkeys k WHERE k.parent_id = p.id) AS passkeys
       FROM parents p ORDER BY p.created_at`,
    )
    .all() as { id: string; display_name: string; passkeys: number }[];
  return rows.map((row) => ({
    id: row.id,
    displayName: row.display_name,
    passkeys: row.passkeys,
    isYou: row.id === youId,
  }));
}

export function addPasskey(db: Db, passkey: StoredPasskey, now: number): void {
  db.prepare(
    'INSERT INTO passkeys (id, parent_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(passkey.id, passkey.parentId, passkey.publicKey, passkey.counter, JSON.stringify(passkey.transports), now);
}

type PasskeyRow = { id: string; parent_id: string; public_key: Uint8Array; counter: number; transports: string | null };
const toPasskey = (row: PasskeyRow): StoredPasskey => ({
  id: row.id,
  parentId: row.parent_id,
  publicKey: new Uint8Array(row.public_key),
  counter: row.counter,
  transports: row.transports ? (JSON.parse(row.transports) as string[]) : [],
});

export function findPasskey(db: Db, id: string): StoredPasskey | null {
  const row = db.prepare('SELECT id, parent_id, public_key, counter, transports FROM passkeys WHERE id = ?').get(id) as
    | PasskeyRow
    | undefined;
  return row ? toPasskey(row) : null;
}

export function listPasskeys(db: Db, parentId: string): StoredPasskey[] {
  const rows = db
    .prepare('SELECT id, parent_id, public_key, counter, transports FROM passkeys WHERE parent_id = ?')
    .all(parentId) as PasskeyRow[];
  return rows.map(toPasskey);
}

export function listPasskeySummaries(db: Db, parentId: string): PasskeySummary[] {
  const rows = db
    .prepare('SELECT id, created_at, last_used_at FROM passkeys WHERE parent_id = ? ORDER BY created_at')
    .all(parentId) as {
    id: string;
    created_at: number;
    last_used_at: number | null;
  }[];
  return rows.map((row) => ({ id: row.id, createdAt: row.created_at, lastUsedAt: row.last_used_at }));
}

export function deletePasskey(db: Db, id: string): void {
  db.prepare('DELETE FROM passkeys WHERE id = ?').run(id);
}

/** Removes the account with its passkeys and sessions. */
export function deleteParent(db: Db, id: string): boolean {
  return db.prepare('DELETE FROM parents WHERE id = ?').run(id).changes > 0;
}

export function touchPasskey(db: Db, id: string, counter: number, now: number): void {
  db.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?').run(counter, now, id);
}

/* -------------------------------------------------------------------- children */

type ChildRow = {
  id: string;
  nickname: string;
  address: string;
  avatar: string;
  language: string;
  reading_level: number;
};
const CHILD_COLUMNS = 'id, nickname, address, avatar, language, reading_level';
const toChild = (row: ChildRow): Child => ({
  id: row.id,
  nickname: row.nickname,
  address: row.address as Child['address'],
  avatar: row.avatar as Child['avatar'],
  language: row.language as Child['language'],
  readingLevel: row.reading_level as Child['readingLevel'],
});
const toCard = (child: Child): ProfileCard => ({ id: child.id, nickname: child.nickname, avatar: child.avatar });

export function listChildren(db: Db): Child[] {
  return (db.prepare(`SELECT ${CHILD_COLUMNS} FROM children ORDER BY created_at`).all() as ChildRow[]).map(toChild);
}

export function findChild(db: Db, id: string): Child | null {
  const row = db.prepare(`SELECT ${CHILD_COLUMNS} FROM children WHERE id = ?`).get(id) as ChildRow | undefined;
  return row ? toChild(row) : null;
}

export function createChild(db: Db, input: ChildInput, now: number): Child {
  const id = randomId();
  db.prepare(
    'INSERT INTO children (id, nickname, address, avatar, language, reading_level, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(id, input.nickname, input.address, input.avatar, input.language, input.readingLevel, now);
  return { id, ...input };
}

export function updateChild(db: Db, id: string, input: ChildInput): Child | null {
  const result = db
    .prepare('UPDATE children SET nickname = ?, address = ?, avatar = ?, language = ?, reading_level = ? WHERE id = ?')
    .run(input.nickname, input.address, input.avatar, input.language, input.readingLevel, id);
  return result.changes === 0 ? null : { id, ...input };
}

/** Deletes the profile for good. Later phases hang memory and measurements on it; they go with it. */
export function deleteChild(db: Db, id: string): boolean {
  return db.prepare('DELETE FROM children WHERE id = ?').run(id).changes > 0;
}

/* -------------------------------------------------------------------- sessions */

export type ParentSession = { parentId: string };
export type DeviceSession = { hash: string; publicId: string; label: string; profiles: ProfileCard[] };

type SessionRow = {
  id_hash: string;
  public_id: string;
  parent_id: string | null;
  label: string | null;
  last_seen_at: number;
};

function findSession(db: Db, kind: 'parent' | 'device', secret: string, now: number): SessionRow | null {
  const row = db
    .prepare(
      'SELECT id_hash, public_id, parent_id, label, last_seen_at FROM sessions WHERE id_hash = ? AND kind = ? AND expires_at > ?',
    )
    .get(sha256(secret), kind, now) as SessionRow | undefined;
  return row ?? null;
}

export function createParentSession(db: Db, parentId: string, now: number): string {
  const secret = randomToken();
  db.prepare(
    "INSERT INTO sessions (id_hash, public_id, kind, parent_id, created_at, last_seen_at, expires_at) VALUES (?, ?, 'parent', ?, ?, ?, ?)",
  ).run(sha256(secret), randomId(), parentId, now, now, now + PARENT_IDLE_TTL);
  return secret;
}

/** A parent session lives only while it is used: every request pushes the expiry forward. */
export function useParentSession(db: Db, secret: string, now: number): ParentSession | null {
  const row = findSession(db, 'parent', secret, now);
  if (!row?.parent_id) return null;
  db.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id_hash = ?').run(
    now,
    now + PARENT_IDLE_TTL,
    row.id_hash,
  );
  return { parentId: row.parent_id };
}

export function deleteSession(db: Db, secret: string): void {
  db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(sha256(secret));
}

export function createDeviceSession(db: Db, input: { label: string; childIds: string[] }, now: number): string {
  const secret = randomToken();
  const hash = sha256(secret);
  db.prepare(
    "INSERT INTO sessions (id_hash, public_id, kind, label, created_at, last_seen_at, expires_at) VALUES (?, ?, 'device', ?, ?, ?, ?)",
  ).run(hash, randomId(), input.label, now, now, now + DEVICE_TTL);
  const link = db.prepare(
    'INSERT OR IGNORE INTO device_profiles (session_hash, child_id) SELECT ?, id FROM children WHERE id = ?',
  );
  for (const childId of input.childIds) link.run(hash, childId);
  return secret;
}

function deviceProfiles(db: Db, hash: string): ProfileCard[] {
  const rows = db
    .prepare(
      `SELECT ${CHILD_COLUMNS} FROM children WHERE id IN (SELECT child_id FROM device_profiles WHERE session_hash = ?) ORDER BY created_at`,
    )
    .all(hash) as ChildRow[];
  return rows.map(toChild).map(toCard);
}

/** Device sessions are long-lived. The last-seen time moves at most once an hour to spare writes. */
export function useDeviceSession(db: Db, secret: string, now: number): DeviceSession | null {
  const row = findSession(db, 'device', secret, now);
  if (!row) return null;
  if (now - row.last_seen_at > 60 * MINUTE) {
    db.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id_hash = ?').run(
      now,
      now + DEVICE_TTL,
      row.id_hash,
    );
  }
  return {
    hash: row.id_hash,
    publicId: row.public_id,
    label: row.label ?? '',
    profiles: deviceProfiles(db, row.id_hash),
  };
}

export function listDevices(db: Db, now: number, thisDeviceHash: string | null): DeviceSummary[] {
  const rows = db
    .prepare(
      "SELECT id_hash, public_id, label, created_at, last_seen_at FROM sessions WHERE kind = 'device' AND expires_at > ? ORDER BY created_at",
    )
    .all(now) as {
    id_hash: string;
    public_id: string;
    label: string | null;
    created_at: number;
    last_seen_at: number;
  }[];
  return rows.map((row) => ({
    id: row.public_id,
    label: row.label ?? '',
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    childIds: deviceProfiles(db, row.id_hash).map((profile) => profile.id),
    isThisDevice: row.id_hash === thisDeviceHash,
  }));
}

export function revokeDevice(db: Db, publicId: string): boolean {
  return db.prepare("DELETE FROM sessions WHERE public_id = ? AND kind = 'device'").run(publicId).changes > 0;
}

export function counts(db: Db, now: number): { parents: number; passkeys: number; children: number; devices: number } {
  const one = (sql: string, ...params: number[]) => (db.prepare(sql).get(...params) as { n: number }).n;
  return {
    parents: one('SELECT COUNT(*) AS n FROM parents'),
    passkeys: one('SELECT COUNT(*) AS n FROM passkeys'),
    children: one('SELECT COUNT(*) AS n FROM children'),
    devices: one("SELECT COUNT(*) AS n FROM sessions WHERE kind = 'device' AND expires_at > ?", now),
  };
}
