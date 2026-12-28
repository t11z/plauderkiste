import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../src/commands.ts';
import { DB_FILE, migrate, openDb } from '../src/db.ts';
import * as store from '../src/store.ts';

let dir: string;
let lines: string[];
const out = (line: string) => lines.push(line);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'plauderkiste-cli-'));
  process.env.DATA_DIR = dir;
  lines = [];
});
afterEach(() => {
  delete process.env.DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function prepare(): void {
  const db = openDb(join(dir, DB_FILE));
  migrate(db);
  store.createParent(db, { displayName: 'Alex', webauthnUserId: 'u1' }, Date.now());
  db.close();
}

describe('operator commands', () => {
  it('refuse to run before the server has created the database', async () => {
    await expect(runCommand('status', [], out)).rejects.toThrow(/No database/);
    expect(existsSync(join(dir, DB_FILE))).toBe(false);
  });

  it('print a recovery code that the server accepts', async () => {
    prepare();
    expect(await runCommand('setup-code', [], out)).toBe(0);
    const code = /Setup code:\s+([0-9A-Z-]+)/.exec(lines.join('\n'))?.[1] ?? '';
    expect(lines.join('\n')).toContain('Open the page /setup of your Plauderkiste');
    const db = openDb(join(dir, DB_FILE));
    expect(store.isSetupCodeValid(db, code, Date.now())).toBe(true);
    db.close();
  });

  it('name the page that takes the code', async () => {
    prepare();
    process.env.PUBLIC_URL = 'https://kiste.example';
    try {
      await runCommand('setup-code', [], out);
    } finally {
      delete process.env.PUBLIC_URL;
    }
    expect(lines.join('\n')).toContain('Open https://kiste.example/setup and');
  });

  it('report what the instance holds', async () => {
    prepare();
    expect(await runCommand('status', [], out)).toBe(0);
    expect(lines.join('\n')).toMatch(/Parent accounts: 1 \(0 passkeys\)/);
  });

  it('write backups and never overwrite one', async () => {
    prepare();
    expect(await runCommand('backup', [], out)).toBe(0);
    expect(readdirSync(join(dir, 'backups'))).toHaveLength(1);

    const target = join(dir, 'copy.sqlite');
    expect(await runCommand('backup', [target], out)).toBe(0);
    const copy = openDb(target);
    expect(store.countParents(copy)).toBe(1);
    copy.close();
    await expect(runCommand('backup', [target], out)).rejects.toThrow(/already exists/);
  });

  it('explain themselves', async () => {
    expect(await runCommand('help', [], out)).toBe(0);
    expect(await runCommand('frobnicate', [], out)).toBe(2);
    expect(lines.join('\n')).toContain('Unknown command: frobnicate');
  });
});
