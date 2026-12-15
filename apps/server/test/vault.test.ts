import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INSTANCE_KEY_FILE, instanceVault, memoryVault } from '../src/vault.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'plauderkiste-vault-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const SECRET = 'sk-test-0123456789abcdef';

describe('vault', () => {
  it('returns what was sealed and never stores it in the clear', () => {
    const vault = memoryVault();
    const sealed = vault.seal('provider-key:anthropic', SECRET);
    expect(Buffer.from(sealed).includes(SECRET)).toBe(false);
    expect(vault.open('provider-key:anthropic', sealed)).toBe(SECRET);
  });

  it('seals the same value differently every time', () => {
    const vault = memoryVault();
    expect(Buffer.from(vault.seal('a', SECRET)).equals(Buffer.from(vault.seal('a', SECRET)))).toBe(false);
  });

  it('does not open a value in another place, with another key or after a change', () => {
    const vault = memoryVault();
    const sealed = vault.seal('provider-key:anthropic', SECRET);
    expect(vault.open('provider-key:openai', sealed)).toBeNull();
    expect(memoryVault().open('provider-key:anthropic', sealed)).toBeNull();

    const altered = Uint8Array.from(sealed);
    altered[altered.length - 1] = (altered[altered.length - 1] ?? 0) ^ 1;
    expect(vault.open('provider-key:anthropic', altered)).toBeNull();
    expect(vault.open('provider-key:anthropic', sealed.subarray(0, 10))).toBeNull();
    expect(vault.open('provider-key:anthropic', new Uint8Array())).toBeNull();
  });
});

describe('instance key', () => {
  it('is created in the volume on first use, readable by the owner only, and reused afterwards', () => {
    const vault = instanceVault(dir, {});
    expect(existsSync(join(dir, INSTANCE_KEY_FILE))).toBe(false);

    const sealed = vault.seal('a', SECRET);
    const file = join(dir, INSTANCE_KEY_FILE);
    expect(readFileSync(file)).toHaveLength(32);
    expect(statSync(file).mode & 0o777).toBe(0o600);

    expect(instanceVault(dir, {}).open('a', sealed)).toBe(SECRET);
  });

  it('comes from INSTANCE_KEY when that is set, without a file', () => {
    const env = { INSTANCE_KEY: 'a-long-passphrase-from-the-environment-0123' };
    const sealed = instanceVault(dir, env).seal('a', SECRET);
    expect(existsSync(join(dir, INSTANCE_KEY_FILE))).toBe(false);
    expect(instanceVault(join(dir, 'elsewhere'), env).open('a', sealed)).toBe(SECRET);
    expect(instanceVault(dir, { INSTANCE_KEY: `${env.INSTANCE_KEY}4` }).open('a', sealed)).toBeNull();
  });

  it('treats an empty INSTANCE_KEY as not set, the way Compose passes on a variable nobody filled in', () => {
    const sealed = instanceVault(dir, { INSTANCE_KEY: '' }).seal('a', SECRET);
    expect(existsSync(join(dir, INSTANCE_KEY_FILE))).toBe(true);
    expect(instanceVault(dir, {}).open('a', sealed)).toBe(SECRET);
  });

  it('refuses a short INSTANCE_KEY and a damaged key file', () => {
    expect(() => instanceVault(dir, { INSTANCE_KEY: 'too-short' })).toThrow(/at least 32 characters/);
    writeFileSync(join(dir, INSTANCE_KEY_FILE), 'half a key');
    expect(() => instanceVault(dir, {}).seal('a', SECRET)).toThrow(/32-byte key/);
  });
});
