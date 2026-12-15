import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupTo, LATEST_SCHEMA_VERSION, MIGRATIONS, migrate, openDb, schemaVersion } from '../src/db.ts';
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
      'message_reactions',
      'messages',
      'notices',
      'occasions_met',
      'parents',
      'passkeys',
      'play_sessions',
      'provider_keys',
      'room_setups',
      'sessions',
      'settings',
      'tokens',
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
