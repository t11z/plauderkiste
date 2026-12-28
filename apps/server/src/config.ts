import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export type Config = {
  /** Origin the browser sees, for example https://kiste.example. Passkeys are bound to its hostname. */
  origin: string;
  rpId: string;
  port: number;
  host: string;
  dataDir: string;
  trustProxy: boolean;
  secureCookies: boolean;
  /** Directory with the built web interface, or null when it is served elsewhere (development). */
  webRoot: string | null;
  /** Directory with persona cards and the other data files that ship with the application. */
  contentDir: string;
  rateLimit: boolean;
};

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function dataDirFromEnv(env: Env = process.env): string {
  return resolve(env.DATA_DIR ?? '/data');
}

export function loadConfig(env: Env = process.env): Config {
  const raw = env.PUBLIC_URL;
  if (!raw) {
    throw new Error('PUBLIC_URL is not set. Passkeys are bound to the hostname, so the public address is mandatory.');
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`PUBLIC_URL is not a valid address: ${raw}`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('PUBLIC_URL must start with https:// or http://');
  }
  if (url.protocol === 'http:' && !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      'PUBLIC_URL must use https. Plain http only works for localhost, because passkeys need a secure context.',
    );
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PUBLIC_URL must not contain a path. Serving below a sub-path is not supported.');
  }
  const port = Number(env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT is not a valid port: ${env.PORT}`);
  }
  const defaultWebRoot = resolve(import.meta.dirname, '../../web/dist');
  const webRoot = env.WEB_ROOT ? resolve(env.WEB_ROOT) : existsSync(defaultWebRoot) ? defaultWebRoot : null;
  return {
    origin: url.origin,
    rpId: url.hostname,
    port,
    host: env.HOST ?? '0.0.0.0',
    dataDir: dataDirFromEnv(env),
    trustProxy: /^(1|true|yes)$/i.test(env.TRUST_PROXY ?? ''),
    secureCookies: url.protocol === 'https:',
    webRoot,
    contentDir: resolve(env.CONTENT_DIR ?? resolve(import.meta.dirname, '../../../content')),
    rateLimit: true,
  };
}
