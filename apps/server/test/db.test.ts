import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupTo, LATEST_SCHEMA_VERSION, MIGRATIONS, migrate, openDb, schemaVersion } from '../src/db.ts';
import * as memories from '../src/memory-store.ts';
import * as rooms from '../src/room-store.ts';
import * as store from '../src/store.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'plauderkiste-db-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const tables = (db: ReturnType<typeof openDb>) =>
  (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map(
    (row) => row.name,
  );

describe('migrations', () => {
  it('bring an empty database to the latest schema without a backup', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    expect(migrate(db, { backupDir: join(dir, 'backups') })).toEqual({
      from: 0,
      to: LATEST_SCHEMA_VERSION,
      backup: null,
    });
    expect(schemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    expect(tables(db)).toEqual([
      'children',
      'device_profiles',
      'episodes',
      'flags',
      'key_stats',
      'memory_facts',
      'memory_threads',
      'message_reactions',
      'messages',
      'notices',
      'occasions_met',
      'parent_actions',
      'parents',
      'passkeys',
      'play_sessions',
      'provider_keys',
      'quest_runs',
      'relation_notes',
      'room_setups',
      'sessions',
      'settings',
      'tokens',
      'typing_milestones',
      'typing_weeks',
      'unlocks',
      'usage',
    ]);
    expect(existsSync(join(dir, 'backups'))).toBe(false);
    expect(migrate(db).from).toBe(LATEST_SCHEMA_VERSION);
    db.close();
  });

  it('carry the data of the first release over to the room schema', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db, { migrations: MIGRATIONS.slice(0, 1) });
    store.createChild(db, { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'en', readingLevel: 2 }, 1);

    const result = migrate(db, { backupDir: join(dir, 'backups'), now: Date.UTC(2026, 0, 5, 12) });
    expect(result).toMatchObject({ from: 1, to: LATEST_SCHEMA_VERSION });
    expect(result.backup).toBe(join(dir, 'backups', 'before-schema-2-20260105T120000Z.sqlite'));
    expect(store.listChildren(db).map((child) => child.nickname)).toEqual(['Kim']);
    expect(db.prepare('SELECT introduced_at FROM children').get()).toEqual({ introduced_at: null });
    db.close();
  });

  it('carry the rooms of the second release over to place and cast', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db, { migrations: MIGRATIONS.slice(0, 2) });
    const child = store.createChild(
      db,
      { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'en', readingLevel: 2 },
      1,
    );
    rooms.markIntroduced(db, child.id, 2);

    const result = migrate(db, { backupDir: join(dir, 'backups'), now: Date.UTC(2026, 0, 5, 12) });
    expect(result).toMatchObject({ from: 2, to: LATEST_SCHEMA_VERSION });
    expect(result.backup).toBe(join(dir, 'backups', 'before-schema-3-20260105T120000Z.sqlite'));
    expect(rooms.isIntroduced(db, child.id)).toBe(true);
    // A child from before the picture board has chosen nothing yet.
    expect(rooms.getRoomSetup(db, child.id)).toEqual({
      backdrop: null,
      cast: null,
      excluded: [],
      boardOpenedAt: null,
      boardPointedAt: null,
    });
    db.close();
  });

  it('carry the sessions of the third release over to memory: they count as waiting for a digest', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db, { migrations: MIGRATIONS.slice(0, 3) });
    const child = store.createChild(
      db,
      { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'en', readingLevel: 2 },
      1,
    );
    db.prepare(
      "INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason) VALUES ('s1', ?, 10, 20, 'left')",
    ).run(child.id);
    db.prepare(
      "INSERT INTO messages (id, child_id, session_id, at, author, text) VALUES ('m1', ?, 's1', 11, 'child', 'Hello')",
    ).run(child.id);

    const result = migrate(db, { backupDir: join(dir, 'backups'), now: Date.UTC(2026, 0, 5, 12) });
    expect(result).toMatchObject({ from: 3, to: LATEST_SCHEMA_VERSION });
    expect(result.backup).toBe(join(dir, 'backups', 'before-schema-4-20260105T120000Z.sqlite'));
    // Where it ended is not known, so the digest takes the room as it stands.
    expect(memories.sessionsToDigest(db, child.id)).toEqual([
      { id: 's1', childId: child.id, endedAt: 20, backdrop: null, cast: null },
    ]);
    expect(memories.sessionMessages(db, 's1').map((message) => message.text)).toEqual(['Hello']);
    expect(memories.loadMemory(db, child.id, 30)).toEqual(memories.EMPTY_MEMORY);
    db.close();
  });

  it('carry the visits of the eighth release over to the daily limit, with every message they hold', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db, { migrations: MIGRATIONS.slice(0, 8) });
    const child = store.createChild(
      db,
      { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'en', readingLevel: 2 },
      1,
    );
    const visit = db.prepare(
      'INSERT INTO play_sessions (id, child_id, started_at, ended_at, end_reason) VALUES (?, ?, ?, ?, ?)',
    );
    visit.run('s1', child.id, 10, 20, 'left');
    visit.run('s2', child.id, 30, 40, 'silence');
    visit.run('s3', child.id, 50, null, null);
    db.prepare(
      "INSERT INTO messages (id, child_id, session_id, at, author, text) VALUES ('m1', ?, 's1', 11, 'child', 'Hello')",
    ).run(child.id);
    db.prepare("INSERT INTO room_setups (child_id, backdrop, cast_ids) VALUES (?, 'bakery', '[]')").run(child.id);

    expect(migrate(db)).toMatchObject({ from: 8, to: LATEST_SCHEMA_VERSION });
    // The column that says how a visit ended was replaced, and what it said is still there.
    const reasons = db.prepare('SELECT id, end_reason FROM play_sessions ORDER BY started_at').all();
    expect(reasons).toEqual([
      { id: 's1', end_reason: 'left' },
      { id: 's2', end_reason: 'silence' },
      { id: 's3', end_reason: null },
    ]);
    expect(memories.sessionMessages(db, 's1').map((message) => message.text)).toEqual(['Hello']);
    // A visit can now end because the day's time is used up, and in no way the room does not know.
    rooms.endPlaySession(db, 's3', 'limit', 60, { backdrop: 'bakery', cast: [] });
    expect(db.prepare("SELECT end_reason FROM play_sessions WHERE id = 's3'").get()).toEqual({ end_reason: 'limit' });
    expect(() => db.prepare("UPDATE play_sessions SET end_reason = 'tired' WHERE id = 's1'").run()).toThrow(/CHECK/);
    // Every child starts with thirty minutes a day, whether it has a room already or not.
    expect(rooms.dayLimit(db, child.id, 100)).toEqual({ limit: 30, extra: 0 });
    db.close();
  });

  it('write a backup of the old state before a later release changes the schema', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db);
    store.createChild(db, { nickname: 'Kim', address: 'neutral', avatar: 'star', language: 'en', readingLevel: 2 }, 1);

    const nextRelease = [...MIGRATIONS, 'CREATE TABLE later (id INTEGER PRIMARY KEY) STRICT'];
    const result = migrate(db, {
      backupDir: join(dir, 'backups'),
      now: Date.UTC(2026, 0, 5, 12),
      migrations: nextRelease,
    });
    expect(result).toMatchObject({ from: LATEST_SCHEMA_VERSION, to: LATEST_SCHEMA_VERSION + 1 });
    expect(result.backup).toBe(
      join(dir, 'backups', `before-schema-${LATEST_SCHEMA_VERSION + 1}-20260105T120000Z.sqlite`),
    );
    expect(tables(db)).toContain('later');

    const backup = openDb(result.backup ?? '');
    expect(schemaVersion(backup)).toBe(LATEST_SCHEMA_VERSION);
    expect(tables(backup)).not.toContain('later');
    expect(store.listChildren(backup).map((child) => child.nickname)).toEqual(['Kim']);
    backup.close();
    db.close();
  });

  it('leave the database untouched when a step fails', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db);
    const broken = [...MIGRATIONS, 'CREATE TABLE half (id INTEGER) STRICT; CREATE TABLE half (id INTEGER) STRICT'];
    expect(() => migrate(db, { migrations: broken })).toThrow();
    expect(schemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
    expect(tables(db)).not.toContain('half');
    db.close();
  });

  it('refuse a database written by a newer release', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db, { migrations: [...MIGRATIONS, 'CREATE TABLE later (id INTEGER) STRICT'] });
    expect(() => migrate(db)).toThrow(/newer image/);
    db.close();
  });
});

describe('database', () => {
  it('enforces foreign keys, so an account takes its passkeys and sessions along', () => {
    const db = openDb(':memory:');
    migrate(db);
    const parentId = store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, 1);
    store.addPasskey(db, { id: 'c1', parentId, publicKey: new Uint8Array([1]), counter: 0, transports: [] }, 1);
    const session = store.createParentSession(db, parentId, 1);
    expect(store.deleteParent(db, parentId)).toBe(true);
    expect(store.findPasskey(db, 'c1')).toBeNull();
    expect(store.useParentSession(db, session, 2)).toBeNull();
    db.close();
  });

  it('copies itself into a file that opens as a complete database', () => {
    const db = openDb(join(dir, 'a.sqlite'));
    migrate(db);
    store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, 1);
    backupTo(db, join(dir, 'copy.sqlite'));
    const copy = openDb(join(dir, 'copy.sqlite'));
    expect(store.countParents(copy)).toBe(1);
    copy.close();
    db.close();
  });
});
