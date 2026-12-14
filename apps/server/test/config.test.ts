import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';

describe('configuration', () => {
  it('derives origin and passkey scope from PUBLIC_URL', () => {
    const config = loadConfig({ PUBLIC_URL: 'https://kiste.example/' });
    expect(config).toMatchObject({
      origin: 'https://kiste.example',
      rpId: 'kiste.example',
      port: 8080,
      secureCookies: true,
      trustProxy: false,
    });
  });

  it('allows plain http for localhost only', () => {
    expect(loadConfig({ PUBLIC_URL: 'http://localhost:8080' })).toMatchObject({
      origin: 'http://localhost:8080',
      rpId: 'localhost',
      secureCookies: false,
    });
    expect(() => loadConfig({ PUBLIC_URL: 'http://kiste.example' })).toThrow(/https/);
  });

  it('refuses a missing, malformed or nested address', () => {
    expect(() => loadConfig({})).toThrow(/PUBLIC_URL is not set/);
    expect(() => loadConfig({ PUBLIC_URL: 'kiste.example' })).toThrow(/not a valid address/);
    expect(() => loadConfig({ PUBLIC_URL: 'ftp://kiste.example' })).toThrow(/https:\/\/ or http:\/\//);
    expect(() => loadConfig({ PUBLIC_URL: 'https://example.org/kiste' })).toThrow(/path/);
  });

  it('reads port, proxy trust and data directory', () => {
    const config = loadConfig({
      PUBLIC_URL: 'https://kiste.example',
      PORT: '9000',
      TRUST_PROXY: 'true',
      DATA_DIR: '/srv/kiste',
    });
    expect(config).toMatchObject({ port: 9000, trustProxy: true, dataDir: '/srv/kiste' });
    expect(() => loadConfig({ PUBLIC_URL: 'https://kiste.example', PORT: 'http' })).toThrow(/PORT/);
    expect(() => loadConfig({ PUBLIC_URL: 'https://kiste.example', PORT: '70000' })).toThrow(/PORT/);
  });
});
