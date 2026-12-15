import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Encrypts the provider keys that parents enter (specification sections 13.5 and 17.3).
 * The instance key comes from INSTANCE_KEY or from a file in the volume. With the file, encryption
 * only protects a database that goes astray on its own, such as a backup that was passed on.
 */
export type Vault = {
  /** label binds the ciphertext to its place, so a value cannot be moved to another row. */
  seal(label: string, plain: string): Uint8Array;
  /** Returns null if the value was sealed with another key or has been altered. */
  open(label: string, sealed: Uint8Array): string | null;
};

export const INSTANCE_KEY_FILE = 'instance.key';
const VERSION = 1;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

export function vaultFromKey(loadKey: () => Uint8Array): Vault {
  let cached: Uint8Array | null = null;
  const key = () => {
    cached ??= loadKey();
    return cached;
  };
  return {
    seal(label, plain) {
      const nonce = randomBytes(NONCE_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key(), nonce);
      cipher.setAAD(Buffer.from(label, 'utf8'));
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return new Uint8Array(Buffer.concat([Buffer.from([VERSION]), nonce, cipher.getAuthTag(), body]));
    },
    open(label, sealed) {
      const bytes = Buffer.from(sealed);
      if (bytes.length < 1 + NONCE_BYTES + TAG_BYTES || bytes[0] !== VERSION) return null;
      try {
        const nonce = bytes.subarray(1, 1 + NONCE_BYTES);
        const tag = bytes.subarray(1 + NONCE_BYTES, 1 + NONCE_BYTES + TAG_BYTES);
        const decipher = createDecipheriv('aes-256-gcm', key(), nonce);
        decipher.setAAD(Buffer.from(label, 'utf8'));
        decipher.setAuthTag(tag);
        const body = bytes.subarray(1 + NONCE_BYTES + TAG_BYTES);
        return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}

/** For tests and for anything that must not touch the disk. */
export function memoryVault(): Vault {
  const key = randomBytes(32);
  return vaultFromKey(() => key);
}

function keyFromFile(dataDir: string): Uint8Array {
  const file = join(dataDir, INSTANCE_KEY_FILE);
  try {
    const existing = readFileSync(file);
    if (existing.length !== 32) throw new Error(`${file} does not hold a 32-byte key.`);
    return existing;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const key = randomBytes(32);
  mkdirSync(dataDir, { recursive: true });
  // "wx" fails if the file appeared in the meantime, so two starts never end up with different keys.
  writeFileSync(file, key, { mode: 0o600, flag: 'wx' });
  return key;
}

/**
 * The key is only loaded, and the file only created, when a provider key is stored or read for the first time.
 * An instance that takes its provider keys from the environment never writes a key file.
 */
export function instanceVault(dataDir: string, env: Record<string, string | undefined> = process.env): Vault {
  // An empty value counts as not set: Compose passes the variable on even when .env leaves it out.
  const secret = env.INSTANCE_KEY || undefined;
  if (secret !== undefined && secret.length < 32) {
    throw new Error('INSTANCE_KEY must be at least 32 characters long, for example from "openssl rand -base64 32".');
  }
  return vaultFromKey(() =>
    secret === undefined
      ? keyFromFile(dataDir)
      : new Uint8Array(hkdfSync('sha256', secret, 'plauderkiste', 'instance-key-v1', 32)),
  );
}
