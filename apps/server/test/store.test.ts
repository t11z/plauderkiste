import { beforeEach, describe, expect, it } from 'vitest';
import { type Db, migrate, openDb } from '../src/db.ts';
import * as store from '../src/store.ts';
import { kim, MINUTE } from './helpers.ts';

const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 0, 5, 12);

let db: Db;
beforeEach(() => {
  db = openDb(':memory:');
  migrate(db);
});

describe('one-time tokens', () => {
  it('can be looked at any number of times and used exactly once', () => {
    store.createToken(db, 'invite', 'secret', { kind: 'parent' }, store.TOKEN_TTL, T0);
    expect(store.peekToken(db, 'invite', 'secret', T0)).toEqual({ kind: 'parent' });
    expect(store.peekToken(db, 'invite', 'secret', T0)).toEqual({ kind: 'parent' });
    expect(store.consumeToken(db, 'invite', 'secret', T0)).toEqual({ kind: 'parent' });
    expect(store.consumeToken(db, 'invite', 'secret', T0)).toBeNull();
  });

  it('expire', () => {
    store.createToken(db, 'pair', 'secret', {}, store.TOKEN_TTL, T0);
    expect(store.peekToken(db, 'pair', 'secret', T0 + store.TOKEN_TTL - 1)).not.toBeNull();
    expect(store.consumeToken(db, 'pair', 'secret', T0 + store.TOKEN_TTL)).toBeNull();
  });

  it('only work for the purpose they were issued for', () => {
    store.createToken(db, 'pair', 'secret', {}, store.TOKEN_TTL, T0);
    expect(store.consumeToken(db, 'invite', 'secret', T0)).toBeNull();
    expect(store.consumeToken(db, 'setup', 'secret', T0)).toBeNull();
    expect(store.consumeToken(db, 'pair', 'secret', T0)).not.toBeNull();
  });

  it('are stored as hashes, like session identifiers', () => {
    store.createToken(db, 'invite', 'invite-secret', {}, store.TOKEN_TTL, T0);
    const parentId = store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, T0);
    const session = store.createParentSession(db, parentId, T0);
    const device = store.createDeviceSession(db, { label: 'Laptop', childIds: [] }, T0);
    const dump = JSON.stringify([db.prepare('SELECT * FROM tokens').all(), db.prepare('SELECT * FROM sessions').all()]);
    for (const secret of ['invite-secret', session, device]) expect(dump).not.toContain(secret);
  });
});

describe('setup codes', () => {
  it('are issued on every start until the first parent exists, and only the newest counts', () => {
    const first = store.issueFirstSetupCode(db, T0);
    const second = store.issueFirstSetupCode(db, T0 + 1);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(store.isSetupCodeValid(db, first ?? '', T0 + 2)).toBe(false);
    expect(store.isSetupCodeValid(db, second ?? '', T0 + 365 * 24 * HOUR)).toBe(true);

    store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, T0);
    expect(store.issueFirstSetupCode(db, T0 + 3)).toBeNull();
  });

  it('for recovery last 15 minutes', () => {
    const code = store.issueRecoveryCode(db, T0);
    expect(store.isSetupCodeValid(db, code.toLowerCase(), T0 + 14 * MINUTE)).toBe(true);
    expect(store.isSetupCodeValid(db, code, T0 + 15 * MINUTE)).toBe(false);
  });

  it('are all gone once one of them was used', () => {
    const first = store.issueRecoveryCode(db, T0);
    const second = store.issueRecoveryCode(db, T0);
    expect(store.consumeSetupCode(db, first, T0)).toBe(true);
    expect(store.consumeSetupCode(db, first, T0)).toBe(false);
    expect(store.isSetupCodeValid(db, second, T0)).toBe(false);
  });
});

describe('parent sessions', () => {
  it('end after ten idle minutes and stay alive while they are used', () => {
    const parentId = store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, T0);
    const session = store.createParentSession(db, parentId, T0);
    expect(store.useParentSession(db, session, T0 + 9 * MINUTE)).toEqual({ parentId });
    expect(store.useParentSession(db, session, T0 + 18 * MINUTE)).toEqual({ parentId });
    expect(store.useParentSession(db, session, T0 + 28 * MINUTE)).toBeNull();
  });

  it('are not accepted as device sessions, nor the other way round', () => {
    const parentId = store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, T0);
    const parent = store.createParentSession(db, parentId, T0);
    const device = store.createDeviceSession(db, { label: 'Laptop', childIds: [] }, T0);
    expect(store.useDeviceSession(db, parent, T0)).toBeNull();
    expect(store.useParentSession(db, device, T0)).toBeNull();
  });
});

describe('device sessions', () => {
  it('show exactly the profiles they were paired for', () => {
    const a = store.createChild(db, kim, T0);
    store.createChild(db, { ...kim, nickname: 'Mo' }, T0 + 1);
    const session = store.createDeviceSession(db, { label: 'Laptop', childIds: [a.id, 'no-such-child'] }, T0);
    expect(store.useDeviceSession(db, session, T0)?.profiles).toEqual([{ id: a.id, nickname: 'Kim', avatar: 'star' }]);
  });

  it('lose a profile when it is deleted', () => {
    const a = store.createChild(db, kim, T0);
    const session = store.createDeviceSession(db, { label: 'Laptop', childIds: [a.id] }, T0);
    store.deleteChild(db, a.id);
    expect(store.useDeviceSession(db, session, T0)?.profiles).toEqual([]);
  });

  it('last 400 days from their last use and note that use at most once an hour', () => {
    const session = store.createDeviceSession(db, { label: 'Laptop', childIds: [] }, T0);
    const lastSeen = () => store.listDevices(db, T0, null)[0]?.lastSeenAt;
    store.useDeviceSession(db, session, T0 + 30 * MINUTE);
    expect(lastSeen()).toBe(T0);
    store.useDeviceSession(db, session, T0 + 2 * HOUR);
    expect(lastSeen()).toBe(T0 + 2 * HOUR);
    expect(store.useDeviceSession(db, session, T0 + 2 * HOUR + store.DEVICE_TTL - 1)).not.toBeNull();
    expect(store.useDeviceSession(db, session, T0 + 2 * HOUR + 2 * store.DEVICE_TTL)).toBeNull();
  });

  it('can be revoked by the id the parent area shows', () => {
    const session = store.createDeviceSession(db, { label: 'Laptop', childIds: [] }, T0);
    const [device] = store.listDevices(db, T0, null);
    expect(device?.label).toBe('Laptop');
    expect(store.revokeDevice(db, device?.id ?? '')).toBe(true);
    expect(store.useDeviceSession(db, session, T0)).toBeNull();
    expect(store.revokeDevice(db, device?.id ?? '')).toBe(false);
  });
});

describe('housekeeping', () => {
  it('removes what has expired and keeps the rest', () => {
    const parentId = store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, T0);
    store.createParentSession(db, parentId, T0);
    store.createDeviceSession(db, { label: 'Laptop', childIds: [] }, T0);
    store.createToken(db, 'pair', 'short', {}, store.TOKEN_TTL, T0);
    store.createToken(db, 'setup', 'forever', {}, null, T0);

    store.purgeExpired(db, T0 + HOUR);
    const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(count('sessions')).toBe(1);
    expect(count('tokens')).toBe(1);
    expect(store.counts(db, T0 + HOUR)).toEqual({ parents: 1, passkeys: 0, children: 0, devices: 1 });
  });
});
