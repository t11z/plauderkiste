import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_CHILDREN } from '@plauderkiste/shared';
import { afterEach, describe, expect, it } from 'vitest';
import * as store from '../src/store.ts';
import { cookieFrom, type Harness, harness, kim, MINUTE, ORIGIN } from './helpers.ts';

let h: Harness;
afterEach(async () => {
  await h?.app.close();
});

async function createChild(parent: string, nickname = 'Kim'): Promise<string> {
  const response = await h.request('POST', '/api/parent/children', { cookie: parent, body: { ...kim, nickname } });
  expect(response.statusCode).toBe(200);
  return response.json().id;
}

describe('cross-cutting safeguards', () => {
  it('accept state-changing requests only from the own origin', async () => {
    h = await harness();
    expect((await h.request('POST', '/api/auth/logout', { origin: 'https://evil.example' })).statusCode).toBe(403);
    expect((await h.request('POST', '/api/auth/logout', { origin: null })).statusCode).toBe(403);
    expect((await h.request('POST', '/api/auth/logout')).statusCode).toBe(200);
    expect((await h.request('GET', '/api/state', { origin: null })).statusCode).toBe(200);
  });

  it('send a strict content security policy and keep API answers out of caches', async () => {
    h = await harness();
    const response = await h.request('GET', '/api/state');
    expect(response.headers['content-security-policy']).toBe(
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    expect(response.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
    });
    expect(response.headers['strict-transport-security']).toBeUndefined();
  });

  it('mark cookies Secure and host-bound when served over https', async () => {
    h = await harness({ config: { origin: 'https://kiste.example', rpId: 'kiste.example', secureCookies: true } });
    const parent = h.signIn(h.parentId);
    const childId = await createChild(parent);
    const response = await h.request('POST', '/api/parent/devices', {
      cookie: parent,
      body: { childIds: [childId], label: 'Laptop' },
    });
    expect(response.cookies[0]).toMatchObject({
      name: '__Host-plauderkiste_device',
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      maxAge: 400 * 24 * 60 * 60,
    });
    expect(response.headers['strict-transport-security']).toBe('max-age=31536000');
  });

  it('throttle the endpoints worth guessing at', async () => {
    h = await harness({ config: { rateLimit: true } });
    const attempt = () => h.request('POST', '/api/pairing/redeem', { body: { code: 'AAAA-BBBB' } });
    for (let i = 0; i < 10; i++) expect((await attempt()).statusCode).toBe(403);
    const blocked = await attempt();
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error).toBe('rate_limited');
  });

  it('answer unknown API paths with JSON and nothing else without a web root', async () => {
    h = await harness();
    const response = await h.request('GET', '/api/nope');
    expect(response.statusCode).toBe(404);
    expect(response.json().error).toBe('not_found');
    expect((await h.request('GET', '/healthz')).json()).toEqual({ ok: true });
  });
});

describe('parent area', () => {
  it('is closed without a parent session, whatever else the browser holds', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const childId = await createChild(parent);
    const paired = await h.request('POST', '/api/parent/devices', {
      cookie: parent,
      body: { childIds: [childId], label: 'Laptop' },
    });
    const device = cookieFrom(paired, 'device');

    for (const cookie of [undefined, device, 'plauderkiste_parent=guessed']) {
      expect((await h.request('GET', '/api/parent/overview', { cookie })).statusCode).toBe(401);
      expect((await h.request('POST', '/api/parent/children', { cookie, body: kim })).statusCode).toBe(401);
      expect(
        (await h.request('POST', '/api/parent/invitations', { cookie, body: { kind: 'parent' } })).statusCode,
      ).toBe(401);
      expect(
        (await h.request('POST', '/api/parent/pairing-codes', { cookie, body: { childIds: [childId], label: 'x' } }))
          .statusCode,
      ).toBe(401);
      expect((await h.request('DELETE', `/api/parent/children/${childId}`, { cookie })).statusCode).toBe(401);
    }
  });

  it('closes again after ten idle minutes and on logout', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    h.clock.now += 9 * MINUTE;
    expect((await h.request('GET', '/api/parent/overview', { cookie: parent })).statusCode).toBe(200);
    h.clock.now += 9 * MINUTE;
    expect((await h.request('GET', '/api/parent/overview', { cookie: parent })).statusCode).toBe(200);
    h.clock.now += 11 * MINUTE;
    expect((await h.request('GET', '/api/parent/overview', { cookie: parent })).statusCode).toBe(401);

    const again = h.signIn(h.parentId);
    expect((await h.request('POST', '/api/auth/logout', { cookie: again })).statusCode).toBe(200);
    expect((await h.request('GET', '/api/parent/overview', { cookie: again })).statusCode).toBe(401);
  });

  it('manages child profiles', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const id = await createChild(parent);

    const updated = await h.request('PUT', `/api/parent/children/${id}`, {
      cookie: parent,
      body: { ...kim, nickname: '  Kimi ', language: 'tr', readingLevel: 3 },
    });
    expect(updated.json()).toEqual({
      id,
      nickname: 'Kimi',
      address: 'neutral',
      avatar: 'star',
      language: 'tr',
      readingLevel: 3,
    });
    expect((await h.request('GET', '/api/parent/overview', { cookie: parent })).json().children).toEqual([
      updated.json(),
    ]);

    for (const body of [
      { ...kim, nickname: ' ' },
      { ...kim, nickname: 'x'.repeat(25) },
      { ...kim, language: 'xx' },
      { ...kim, readingLevel: 4 },
      { ...kim, avatar: 'photo' },
      {},
    ]) {
      const response = await h.request('POST', '/api/parent/children', { cookie: parent, body });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toBe('invalid_input');
    }

    expect((await h.request('PUT', '/api/parent/children/unknown', { cookie: parent, body: kim })).statusCode).toBe(
      404,
    );
    expect((await h.request('DELETE', `/api/parent/children/${id}`, { cookie: parent })).statusCode).toBe(200);
    expect((await h.request('DELETE', `/api/parent/children/${id}`, { cookie: parent })).statusCode).toBe(404);
  });

  it('stops at the maximum number of profiles', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    for (let i = 0; i < MAX_CHILDREN; i++) await createChild(parent, `Kim ${i}`);
    const response = await h.request('POST', '/api/parent/children', { cookie: parent, body: kim });
    expect(response.statusCode).toBe(409);
    expect(response.json().error).toBe('limit_reached');
  });

  it('lets a parent remove another parent but not themselves', async () => {
    h = await harness();
    const samId = h.addParent('Sam', 'cred-sam');
    const alex = h.signIn(h.parentId);
    const sam = h.signIn(samId);

    const overview = (await h.request('GET', '/api/parent/overview', { cookie: alex })).json();
    expect(overview.parents).toEqual([
      { id: h.parentId, displayName: 'Alex', passkeys: 1, isYou: true },
      { id: samId, displayName: 'Sam', passkeys: 1, isYou: false },
    ]);

    const own = await h.request('DELETE', `/api/parent/parents/${h.parentId}`, { cookie: alex });
    expect(own.statusCode).toBe(409);
    expect((await h.request('DELETE', `/api/parent/parents/${samId}`, { cookie: alex })).statusCode).toBe(200);
    expect((await h.request('GET', '/api/parent/overview', { cookie: sam })).statusCode).toBe(401);
    expect(store.findPasskey(h.db, 'cred-sam')).toBeNull();
  });

  it('lets a parent remove an own passkey, except the last one and those of others', async () => {
    h = await harness();
    h.addParent('Sam', 'cred-sam');
    const alex = h.signIn(h.parentId);

    const last = await h.request('DELETE', '/api/parent/passkeys/cred-alex', { cookie: alex });
    expect(last.statusCode).toBe(409);
    expect(last.json().error).toBe('last_passkey');
    expect((await h.request('DELETE', '/api/parent/passkeys/cred-sam', { cookie: alex })).statusCode).toBe(404);

    store.addPasskey(
      h.db,
      { id: 'cred-alex-2', parentId: h.parentId, publicKey: new Uint8Array([4]), counter: 0, transports: [] },
      h.clock.now,
    );
    expect((await h.request('GET', '/api/parent/overview', { cookie: alex })).json().passkeys).toHaveLength(2);
    expect((await h.request('DELETE', '/api/parent/passkeys/cred-alex', { cookie: alex })).statusCode).toBe(200);
    expect(store.listPasskeys(h.db, h.parentId).map((passkey) => passkey.id)).toEqual(['cred-alex-2']);
  });
});

describe('device pairing and the child view', () => {
  it('tells an unpaired device nothing about the household', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const childId = await createChild(parent);
    expect((await h.request('GET', '/api/state')).json()).toEqual({ setupNeeded: false, profiles: null });
    expect((await h.request('GET', `/api/room/${childId}`)).statusCode).toBe(401);
    // A parent session alone is not a paired device either.
    expect((await h.request('GET', `/api/room/${childId}`, { cookie: parent })).statusCode).toBe(401);
  });

  it('pairs another device with a code that works once and only for the chosen profiles', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const kimId = await createChild(parent, 'Kim');
    const moId = await createChild(parent, 'Mo');

    const issued = await h.request('POST', '/api/parent/pairing-codes', {
      cookie: parent,
      body: { childIds: [kimId], label: 'Tablet' },
    });
    const { code, url, expiresAt } = issued.json();
    expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(url).toBe(`${ORIGIN}/#pair=${code}`);
    expect(expiresAt).toBe(h.clock.now + 15 * MINUTE);

    const redeemed = await h.request('POST', '/api/pairing/redeem', {
      body: { code: code.toLowerCase().replace('-', ' ') },
    });
    expect(redeemed.statusCode).toBe(200);
    expect(redeemed.json()).toEqual({ setupNeeded: false, profiles: [{ id: kimId, nickname: 'Kim', avatar: 'star' }] });
    const device = cookieFrom(redeemed, 'device');

    expect((await h.request('GET', '/api/state', { cookie: device })).json().profiles).toHaveLength(1);
    const room = await h.request('GET', `/api/room/${kimId}`, { cookie: device });
    expect(room.json()).toMatchObject({ child: { id: kimId, ...kim }, language: 'de', history: [], phase: 'waiting' });
    expect(room.json().cast.map((character: { id: string }) => character.id)).toEqual([
      'bolle',
      'pixel',
      'flora',
      'knurr',
      'mimi',
    ]);
    expect((await h.request('GET', `/api/room/${moId}`, { cookie: device })).statusCode).toBe(404);
    expect((await h.request('GET', '/api/room/unknown', { cookie: device })).statusCode).toBe(404);

    expect((await h.request('POST', '/api/pairing/redeem', { body: { code } })).statusCode).toBe(403);
  });

  it('lets a pairing code lapse after 15 minutes', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const childId = await createChild(parent);
    const { code } = (
      await h.request('POST', '/api/parent/pairing-codes', {
        cookie: parent,
        body: { childIds: [childId], label: 'Tablet' },
      })
    ).json();
    h.clock.now += 15 * MINUTE;
    expect((await h.request('POST', '/api/pairing/redeem', { body: { code } })).statusCode).toBe(403);
  });

  it('pairs the browser the parent is using and lists it as this device', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const childId = await createChild(parent);
    const paired = await h.request('POST', '/api/parent/devices', {
      cookie: parent,
      body: { childIds: [childId], label: 'Laptop' },
    });
    const device = cookieFrom(paired, 'device');
    expect(paired.cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });

    const overview = (await h.request('GET', '/api/parent/overview', { cookie: `${parent}; ${device}` })).json();
    expect(overview.devices).toEqual([
      {
        id: expect.any(String),
        label: 'Laptop',
        createdAt: h.clock.now,
        lastSeenAt: h.clock.now,
        childIds: [childId],
        isThisDevice: true,
      },
    ]);
    // The id shown to parents is not the session secret.
    expect(device).not.toContain(overview.devices[0].id);
  });

  it('ends the child view when the device is unpaired or the profile deleted', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const kimId = await createChild(parent, 'Kim');
    const moId = await createChild(parent, 'Mo');
    const device = cookieFrom(
      await h.request('POST', '/api/parent/devices', {
        cookie: parent,
        body: { childIds: [kimId, moId], label: 'Laptop' },
      }),
      'device',
    );

    await h.request('DELETE', `/api/parent/children/${moId}`, { cookie: parent });
    expect((await h.request('GET', '/api/state', { cookie: device })).json().profiles).toEqual([
      { id: kimId, nickname: 'Kim', avatar: 'star' },
    ]);
    expect((await h.request('GET', `/api/room/${moId}`, { cookie: device })).statusCode).toBe(404);

    const { devices } = (await h.request('GET', '/api/parent/overview', { cookie: parent })).json();
    expect((await h.request('DELETE', `/api/parent/devices/${devices[0].id}`, { cookie: parent })).statusCode).toBe(
      200,
    );
    expect((await h.request('GET', '/api/state', { cookie: device })).json().profiles).toBeNull();
    expect((await h.request('GET', `/api/room/${kimId}`, { cookie: device })).statusCode).toBe(401);
    expect((await h.request('DELETE', `/api/parent/devices/${devices[0].id}`, { cookie: parent })).statusCode).toBe(
      404,
    );
  });
});

describe('passkey ceremonies up to the point where a browser is needed', () => {
  it('start the first setup only with the code from the log', async () => {
    h = await harness({ parent: false });
    expect((await h.request('GET', '/api/state')).json()).toEqual({ setupNeeded: true, profiles: null });
    const code = store.issueFirstSetupCode(h.db, h.clock.now) ?? '';

    const wrong = await h.request('POST', '/api/setup/options', {
      body: { code: 'AAAA-BBBB-CCCC', displayName: 'Alex' },
    });
    expect(wrong.statusCode).toBe(403);
    expect(wrong.json().error).toBe('invalid_code');

    const started = await h.request('POST', '/api/setup/options', {
      body: { code: code.toLowerCase(), displayName: 'Alex' },
    });
    expect(started.statusCode).toBe(200);
    const { flowId, options } = started.json();
    expect(options.rp).toEqual({ name: 'Plauderkiste', id: 'localhost' });
    expect(options.user.name).toBe('Alex');
    expect(options.authenticatorSelection).toMatchObject({ residentKey: 'required', userVerification: 'required' });
    expect(options.attestation).toBe('none');

    // A made-up answer does not create an account, and the attempt cannot be replayed.
    const forged = await h.request('POST', '/api/setup/verify', {
      body: { flowId, response: { id: 'x', rawId: 'x', type: 'public-key', response: {} } },
    });
    expect(forged.statusCode).toBe(400);
    expect(forged.json().error).toBe('verification_failed');
    expect((await h.request('POST', '/api/setup/verify', { body: { flowId, response: {} } })).json().error).toBe(
      'flow_expired',
    );
    expect(store.countParents(h.db)).toBe(0);
    expect(store.isSetupCodeValid(h.db, code, h.clock.now)).toBe(true);
  });

  it('ask for a discoverable passkey with user verification at sign-in and reject unknown credentials', async () => {
    h = await harness();
    const started = await h.request('POST', '/api/auth/options');
    const { flowId, options } = started.json();
    expect(options).toMatchObject({ rpId: 'localhost', userVerification: 'required' });
    expect(options.allowCredentials ?? []).toEqual([]);

    const unknown = await h.request('POST', '/api/auth/verify', {
      body: { flowId, response: { id: 'nobody', rawId: 'nobody', type: 'public-key', response: {} } },
    });
    expect(unknown.statusCode).toBe(401);
    expect(unknown.cookies).toEqual([]);

    const second = (await h.request('POST', '/api/auth/options')).json();
    const forged = await h.request('POST', '/api/auth/verify', {
      body: {
        flowId: second.flowId,
        response: { id: 'cred-alex', rawId: 'cred-alex', type: 'public-key', response: {} },
      },
    });
    expect(forged.statusCode).toBe(401);
    expect(forged.cookies).toEqual([]);
  });

  it('issue invitation links that carry the token in the fragment', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);

    const invitation = (
      await h.request('POST', '/api/parent/invitations', { cookie: parent, body: { kind: 'parent' } })
    ).json();
    expect(invitation.url).toMatch(new RegExp(`^${ORIGIN}/#invite=[\\w-]{32}$`));
    expect(invitation.expiresAt).toBe(h.clock.now + 15 * MINUTE);
    const token = invitation.url.split('=')[1];

    expect((await h.request('POST', '/api/invitations/options', { body: { token } })).statusCode).toBe(400);
    expect(
      (await h.request('POST', '/api/invitations/options', { body: { token: 'made-up', displayName: 'Sam' } }))
        .statusCode,
    ).toBe(403);
    const started = await h.request('POST', '/api/invitations/options', { body: { token, displayName: 'Sam' } });
    expect(started.statusCode).toBe(200);
    expect(started.json().options.user.name).toBe('Sam');
    expect(started.json().options.excludeCredentials).toEqual([]);

    h.clock.now += 15 * MINUTE;
    expect(
      (await h.request('POST', '/api/invitations/options', { body: { token, displayName: 'Sam' } })).statusCode,
    ).toBe(403);
  });

  it('bind an additional passkey to the account that asked for it', async () => {
    h = await harness();
    const parent = h.signIn(h.parentId);
    const link = (
      await h.request('POST', '/api/parent/invitations', { cookie: parent, body: { kind: 'passkey' } })
    ).json();
    expect(link.url).toContain('/#passkey=');

    const started = (
      await h.request('POST', '/api/invitations/options', { body: { token: link.url.split('=')[1] } })
    ).json();
    expect(started.options.user.name).toBe('Alex');
    expect(started.options.user.id).toBe(store.findParent(h.db, h.parentId)?.webauthnUserId);
    expect(started.options.excludeCredentials.map((credential: { id: string }) => credential.id)).toEqual([
      'cred-alex',
    ]);
  });
});

describe('web interface', () => {
  it('is served with long-lived assets, a fresh entry page and a fallback for app routes', async () => {
    const root = mkdtempSync(join(tmpdir(), 'plauderkiste-web-'));
    try {
      mkdirSync(join(root, 'assets'));
      writeFileSync(join(root, 'index.html'), '<!doctype html><title>Plauderkiste</title>');
      writeFileSync(join(root, 'assets', 'index-abc123.js'), 'console.log(1)');
      h = await harness({ config: { webRoot: root } });

      const page = await h.request('GET', '/', { origin: null });
      expect(page.body).toContain('<title>Plauderkiste</title>');
      expect(page.headers['cache-control']).toBe('no-cache');
      expect(page.headers['content-security-policy']).toContain("default-src 'self'");

      const asset = await h.request('GET', '/assets/index-abc123.js', { origin: null });
      expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');

      const route = await h.request('GET', '/room/some-child', { origin: null });
      expect(route.statusCode).toBe(200);
      expect(route.body).toContain('<title>Plauderkiste</title>');

      expect((await h.request('GET', '/api/nope', { origin: null })).headers['content-type']).toContain(
        'application/json',
      );
      expect((await h.request('GET', '/../helpers.ts', { origin: null })).body).not.toContain('harness');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
