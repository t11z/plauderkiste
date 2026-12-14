import { describe, expect, it } from 'vitest';
import { humanCode, normalizeCode, randomToken, sha256 } from '../src/secrets.ts';

describe('codes for humans', () => {
  it('come in groups of four from an alphabet without look-alikes', () => {
    for (let i = 0; i < 200; i++) {
      expect(humanCode(3)).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    }
  });

  it('survive the way people type them', () => {
    expect(normalizeCode('7k3f-9qxd')).toBe('7K3F-9QXD');
    expect(normalizeCode(' 7K3F 9QXD ')).toBe('7K3F-9QXD');
    expect(normalizeCode('7k3f9qxd')).toBe('7K3F-9QXD');
    expect(normalizeCode('OIL0-ABCD')).toBe('0110-ABCD');
    expect(normalizeCode('')).toBe('');
  });

  it('round-trip through normalization unchanged', () => {
    for (let i = 0; i < 200; i++) {
      const code = humanCode(2);
      expect(normalizeCode(code.toLowerCase())).toBe(code);
    }
  });
});

describe('secrets', () => {
  it('are long, URL-safe and never repeat', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => randomToken()));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(/^[\w-]{43}$/);
  });

  it('are hashed with SHA-256', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
