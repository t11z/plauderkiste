import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import {
  type AppState,
  type Child,
  type ChildReport,
  type ChildRoom,
  type CostOverview,
  DAY_EXTENSION,
  type Flow,
  type Invitation,
  type InvitationKind,
  type LlmSettings,
  MAX_CHILDREN,
  type ModelInfo,
  type ModelTest,
  type PairingCode,
  type ParentOverview,
  PROVIDERS,
  type ProviderId,
  type RoomEvent,
  type RoomSnapshot,
  type WebhookState,
} from '@plauderkiste/shared';
import {
  budgetInput,
  childInput,
  dayLimitInput,
  exclusionsInput,
  flowVerifyInput,
  helplineInput,
  invitationInput,
  invitationOptionsInput,
  modelChoiceInput,
  ollamaInput,
  overviewQuery,
  pairingInput,
  pairingRedeemInput,
  priceInput,
  providerKeyInput,
  questTypesInput,
  readAloudInput,
  retentionInput,
  roomBoardInput,
  roomBuyInput,
  roomLeaveInput,
  roomMessageInput,
  roomMoveInput,
  roomReactionInput,
  roomShopInput,
  roomTypingInput,
  roomUseInput,
  roomVisibilityInput,
  secondCheckInput,
  setupOptionsInput,
  startDayInput,
  verbatimInput,
  webhookInput,
} from '@plauderkiste/shared/schemas';
import {
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest, LogController } from 'fastify';
import { ZodError } from 'zod';
import type { Config } from './config.ts';
import { type Content, characterOf, loadContent, personaText, placeOf } from './content.ts';
import * as costs from './cost.ts';
import { type Db, tx } from './db.ts';
import { direct } from './engine/director.ts';
import { type Room, RoomHub, realTimers, type Subscriber, type Timers } from './engine/room.ts';
import { exclusionsAllowed, loadStage, resolveBackdrop, resolveCast } from './engine/stage.ts';
import { createBackend } from './llm/backend.ts';
import { createLlmService, type LlmService, normalizeBaseUrl } from './llm/service.ts';
import { type LlmBackend, LlmFailure } from './llm/types.ts';
import * as memories from './memory-store.ts';
import { childReport, childSummary } from './parent-report.ts';
import * as questRuns from './quest-store.ts';
import * as rooms from './room-store.ts';
import { humanCode, normalizeCode, randomToken } from './secrets.ts';
import * as store from './store.ts';
import { instanceVault, type Vault } from './vault.ts';
import { createWebhook, WebhookAddressError } from './webhook.ts';

export type Context = {
  config: Config;
  db: Db;
  /** Injected so tests can move time. */
  now: () => number;
  logger?: boolean;
  /** The rest is injected by tests only. In production everything comes from the configuration. */
  timers?: Timers;
  content?: Content;
  vault?: Vault;
  backend?: LlmBackend;
  env?: Record<string, string | undefined>;
  random?: () => number;
  /** What calls the parents' webhook. */
  fetch?: typeof fetch;
};

declare module 'fastify' {
  interface FastifyInstance {
    rooms: RoomHub;
    llm: LlmService;
  }
}

/** Keeps proxies from closing a quiet event stream. */
const HEARTBEAT = 25_000;
/** How many lines of the log of parents' actions the parent area shows. The log itself keeps twelve months. */
const ACTIONS_IN_OVERVIEW = 50;

/** A profile that exists only for the test call of a newly chosen model. */
const TEST_CHILD: Child = {
  id: 'test',
  nickname: 'Kim',
  avatar: 'star',
  address: 'neutral',
  language: 'en',
  readingLevel: 2,
};

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type SetupFlow = { purpose: 'setup'; challenge: string; code: string; displayName: string; userId: string };
type InviteFlow = {
  purpose: 'invite';
  challenge: string;
  token: string;
  kind: InvitationKind;
  displayName: string | null;
  userId: string;
  parentId: string | null;
};
type AuthFlow = { purpose: 'auth'; challenge: string };
type AnyFlow = SetupFlow | InviteFlow | AuthFlow;
type InvitePayload = { kind: InvitationKind; parentId: string };
type PairPayload = { childIds: string[]; label: string };

const RP_NAME = 'Plauderkiste';

export async function buildApp(ctx: Context): Promise<FastifyInstance> {
  const { config, db, now } = ctx;
  const app = Fastify({
    // Requests are not logged one by one: a household does not need an access log, and the log stays free of personal traces.
    logger: ctx.logger
      ? { level: process.env.LOG_LEVEL ?? 'info', redact: ['req.headers.cookie', 'req.headers.authorization'] }
      : false,
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: config.trustProxy,
    bodyLimit: 64 * 1024,
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  const limit = (max: number) => ({
    config: { rateLimit: { max: config.rateLimit ? max : 1_000_000, timeWindow: 60_000 } },
  });
  /** Sign-in, setup and code endpoints are the ones worth guessing at, so they are throttled per address. */
  const throttled = limit(10);
  /** Every message can cost a model call. No child types this fast; a script might. */
  const messageLimit = limit(30);
  const signalLimit = limit(240);

  const content = ctx.content ?? loadContent(config.contentDir);
  const vault = ctx.vault ?? instanceVault(config.dataDir, ctx.env);
  const timers = ctx.timers ?? realTimers;
  const webhook = createWebhook({ db, vault, now, timers, fetch: ctx.fetch });
  const llm = createLlmService({
    db,
    vault,
    backend: ctx.backend ?? createBackend(),
    rules: content.models,
    now,
    env: ctx.env,
  });
  const hub = new RoomHub({
    db,
    llm,
    content,
    timers,
    now,
    random: ctx.random,
    onSerious: () => webhook.flagged(),
    // Whatever goes wrong inside a room is logged without the conversation it happened in.
    onError: (error) => app.log.error({ kind: error instanceof Error ? error.name : 'unknown' }, 'room failed'),
  });
  app.decorate('rooms', hub);
  app.decorate('llm', llm);
  app.addHook('onClose', async () => {
    webhook.stop();
    hub.shutdown();
    // A digest that is being written finishes before the database closes.
    await hub.digester.idle();
  });

  const cookieName = (kind: 'parent' | 'device') => `${config.secureCookies ? '__Host-' : ''}plauderkiste_${kind}`;
  const cookieBase = { path: '/', httpOnly: true, sameSite: 'strict', secure: config.secureCookies } as const;
  const deviceCookie = { ...cookieBase, maxAge: Math.floor(store.DEVICE_TTL / 1000) };

  /* ------------------------------------------------------------ cross-cutting */

  app.addHook('onRequest', async (request) => {
    if (!request.url.startsWith('/api/')) return;
    if (request.method === 'GET' || request.method === 'HEAD') return;
    if (request.headers.origin !== config.origin) {
      throw new HttpError(403, 'forbidden_origin', 'This request did not come from the application itself.');
    }
  });

  app.addHook('onSend', async (request, reply) => {
    reply.header(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    reply.header('Cross-Origin-Resource-Policy', 'same-origin');
    reply.header(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self), publickey-credentials-create=(self)',
    );
    if (config.secureCookies) reply.header('Strict-Transport-Security', 'max-age=31536000');
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError)
      return reply.status(error.status).send({ error: error.code, message: error.message });
    if (error instanceof ZodError) {
      return reply.status(400).send({ error: 'invalid_input', message: 'The request is incomplete or malformed.' });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 429) {
      return reply
        .status(429)
        .send({ error: 'rate_limited', message: 'Too many attempts. Wait a minute and try again.' });
    }
    if (status && status >= 400 && status < 500) {
      return reply.status(status).send({ error: 'bad_request', message: 'The request could not be processed.' });
    }
    request.log.error(error);
    return reply.status(500).send({ error: 'internal', message: 'Something went wrong on the server.' });
  });

  /* ------------------------------------------------------------------ helpers */

  function requireParent(request: FastifyRequest): store.ParentSession {
    const secret = request.cookies[cookieName('parent')];
    const session = secret ? store.useParentSession(db, secret, now()) : null;
    if (!session) throw new HttpError(401, 'unauthorized', 'The parent area needs a fresh passkey confirmation.');
    return session;
  }

  function currentDevice(request: FastifyRequest): store.DeviceSession | null {
    const secret = request.cookies[cookieName('device')];
    return secret ? store.useDeviceSession(db, secret, now()) : null;
  }

  function startParentSession(request: FastifyRequest, reply: FastifyReply, parentId: string): void {
    const previous = request.cookies[cookieName('parent')];
    if (previous) store.deleteSession(db, previous);
    reply.setCookie(cookieName('parent'), store.createParentSession(db, parentId, now()), cookieBase);
  }

  function startDeviceSession(request: FastifyRequest, reply: FastifyReply, input: PairPayload): void {
    const previous = request.cookies[cookieName('device')];
    if (previous) store.deleteSession(db, previous);
    const secret = store.createDeviceSession(db, input, now());
    reply.setCookie(cookieName('device'), secret, deviceCookie);
  }

  function startFlow<T>(flow: AnyFlow, options: T): Flow<T> {
    const flowId = randomToken(24);
    store.createToken(db, 'flow', flowId, flow, store.FLOW_TTL, now());
    return { flowId, options };
  }

  function finishFlow<P extends AnyFlow['purpose']>(flowId: string, purpose: P): Extract<AnyFlow, { purpose: P }> {
    const flow = store.consumeToken<AnyFlow>(db, 'flow', flowId, now());
    if (!flow || flow.purpose !== purpose) {
      throw new HttpError(400, 'flow_expired', 'This sign-in attempt has expired. Please start again.');
    }
    return flow as Extract<AnyFlow, { purpose: P }>;
  }

  function registrationOptions(user: { id: string; name: string }, existing: store.StoredPasskey[]) {
    return generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: config.rpId,
      userName: user.name,
      userDisplayName: user.name,
      userID: new Uint8Array(Buffer.from(user.id, 'base64url')),
      attestationType: 'none',
      excludeCredentials: existing.map((passkey) => ({
        id: passkey.id,
        transports: passkey.transports as AuthenticatorTransport[],
      })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
  }

  async function verifyRegistration(
    response: unknown,
    challenge: string,
  ): Promise<Omit<store.StoredPasskey, 'parentId'>> {
    const failed = new HttpError(400, 'verification_failed', 'The passkey could not be verified.');
    let result: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
    try {
      result = await verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpId,
        requireUserVerification: true,
      });
    } catch {
      throw failed;
    }
    if (!result.verified || !result.registrationInfo) throw failed;
    const { credential } = result.registrationInfo;
    return {
      id: credential.id,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports: credential.transports ?? [],
    };
  }

  /* ------------------------------------------------------------- public state */

  app.get('/healthz', async () => ({ ok: true }));

  app.get('/api/state', async (request, reply): Promise<AppState> => {
    const secret = request.cookies[cookieName('device')];
    const device = currentDevice(request);
    // Renewing the cookie keeps a device that is in use paired; an unused one lapses on its own.
    if (secret && device) reply.setCookie(cookieName('device'), secret, deviceCookie);
    return { setupNeeded: store.countParents(db) === 0, profiles: device ? device.profiles : null };
  });

  /* ------------------------------------------------- first-time setup, recovery */

  app.post('/api/setup/options', throttled, async (request) => {
    const input = setupOptionsInput.parse(request.body);
    if (!store.isSetupCodeValid(db, input.code, now())) {
      throw new HttpError(
        403,
        'invalid_code',
        'This setup code is not valid. The current one is in the container log.',
      );
    }
    const userId = randomToken(16);
    const options = await registrationOptions({ id: userId, name: input.displayName }, []);
    return startFlow(
      { purpose: 'setup', challenge: options.challenge, code: input.code, displayName: input.displayName, userId },
      options,
    );
  });

  app.post('/api/setup/verify', throttled, async (request, reply) => {
    const input = flowVerifyInput.parse(request.body);
    const flow = finishFlow(input.flowId, 'setup');
    const passkey = await verifyRegistration(input.response, flow.challenge);
    const parentId = tx(db, () => {
      if (!store.consumeSetupCode(db, flow.code, now())) {
        throw new HttpError(403, 'invalid_code', 'This setup code has already been used or has expired.');
      }
      const id = store.createParent(db, { displayName: flow.displayName, webauthnUserId: flow.userId }, now());
      store.addPasskey(db, { ...passkey, parentId: id }, now());
      return id;
    });
    startParentSession(request, reply, parentId);
    return { ok: true };
  });

  /* ------------------------------------------------------------ parent sign-in */

  app.post('/api/auth/options', throttled, async () => {
    const options = await generateAuthenticationOptions({
      rpID: config.rpId,
      userVerification: 'required',
      allowCredentials: [],
    });
    return startFlow({ purpose: 'auth', challenge: options.challenge }, options);
  });

  app.post('/api/auth/verify', throttled, async (request, reply) => {
    const input = flowVerifyInput.parse(request.body);
    const flow = finishFlow(input.flowId, 'auth');
    const response = input.response as AuthenticationResponseJSON;
    const failed = new HttpError(
      401,
      'verification_failed',
      'This passkey does not belong to a parent of this instance.',
    );
    const passkey = typeof response?.id === 'string' ? store.findPasskey(db, response.id) : null;
    if (!passkey) throw failed;
    let result: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
    try {
      result = await verifyAuthenticationResponse({
        response,
        expectedChallenge: flow.challenge,
        expectedOrigin: config.origin,
        expectedRPID: config.rpId,
        requireUserVerification: true,
        credential: {
          id: passkey.id,
          publicKey: new Uint8Array(passkey.publicKey),
          counter: passkey.counter,
          transports: passkey.transports as AuthenticatorTransport[],
        },
      });
    } catch {
      throw failed;
    }
    if (!result.verified) throw failed;
    store.touchPasskey(db, passkey.id, result.authenticationInfo.newCounter, now());
    startParentSession(request, reply, passkey.parentId);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const secret = request.cookies[cookieName('parent')];
    if (secret) store.deleteSession(db, secret);
    reply.clearCookie(cookieName('parent'), cookieBase);
    return { ok: true };
  });

  /* --------------------------------------------------------------- parent area */

  /** Where a child's room plays, who is in it, and what the parents took out of it. */
  function childRoom(childId: string): ChildRoom {
    const stage = loadStage(db, content, childId);
    return {
      childId,
      place: stage.backdrop.id,
      cast: stage.cast.map((persona) => persona.id),
      excluded: stage.excluded,
      questTypesOff: questRuns.questTypesOff(db, childId),
      day: rooms.dayBudget(db, childId, now()),
    };
  }

  /** The cost overview as it stands, with the model in use listed even before its first call. */
  const costNow = (): CostOverview => costs.costOverview(db, content.prices, now(), llm.current());

  /** language: the language the parent reads in. Names and introductions of characters and places come in it. */
  app.get('/api/parent/overview', async (request): Promise<ParentOverview> => {
    const session = requireParent(request);
    const device = currentDevice(request);
    const language = overviewQuery.parse(request.query).language ?? 'en';
    const children = store.listChildren(db);
    return {
      parents: store.listParents(db, session.parentId),
      passkeys: store.listPasskeySummaries(db, session.parentId),
      children,
      rooms: children.map((child) => childRoom(child.id)),
      characters: [...content.personas.values()].map((persona) => ({
        ...characterOf(persona, language),
        intro: personaText(persona, language).text.intro,
      })),
      places: [...content.backdrops.values()].map((backdrop) => placeOf(backdrop, language)),
      devices: store.listDevices(db, now(), device?.hash ?? null),
      notices: rooms.listNotices(db),
      helpline: {
        country: rooms.helplineCountry(db),
        entries: [...content.helplines.values()].map(({ country, name, number, verified }) => ({
          country,
          name,
          number,
          verified,
        })),
      },
      summaries: children.map((child) => childSummary(db, child.id, now())),
      verbatimOnSerious: rooms.verbatimOnSerious(db),
      actions: memories.listParentActions(db, ACTIONS_IN_OVERVIEW),
      cost: costNow(),
      verbatimDays: rooms.verbatimDays(db),
      secondCheck: rooms.secondCheck(db),
      readAloud: rooms.readAloud(db),
      webhook: webhook.state(),
    };
  });

  /**
   * What the parent area shows about one child (section 11.1): overview, typing progress, what the
   * visits were about and the notes about worries. language: the language the parent reads in.
   */
  app.get<{ Params: { id: string } }>('/api/parent/children/:id/report', async (request): Promise<ChildReport> => {
    requireParent(request);
    const language = overviewQuery.parse(request.query).language ?? 'en';
    const child = store.findChild(db, request.params.id);
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    return childReport(db, content, child, language, now());
  });

  /** A parent has read the notes about a child. They stay in the list and no longer count as open. */
  app.post<{ Params: { id: string } }>('/api/parent/children/:id/flags/seen', async (request) => {
    requireParent(request);
    const child = store.findChild(db, request.params.id);
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    memories.markFlagsSeen(db, child.id, now());
    return { ok: true };
  });

  /**
   * Switches on or off that a serious note shows what the child wrote (section 10.3). It applies to
   * every child, never to a note that concerns the home, and each change is logged with the account.
   */
  app.put('/api/parent/verbatim', async (request) => {
    const session = requireParent(request);
    const { on } = verbatimInput.parse(request.body);
    if (rooms.verbatimOnSerious(db) !== on) {
      rooms.setVerbatimOnSerious(db, on);
      memories.logParentAction(db, session.parentId, on ? 'verbatim-on' : 'verbatim-off', '', now());
    }
    return { ok: true };
  });

  /**
   * Sets how many days the wording of the conversations is kept (section 16.2). A shorter time
   * holds at once: what is older than it is deleted before the answer goes out.
   */
  app.put('/api/parent/retention', async (request) => {
    const session = requireParent(request);
    const { days } = retentionInput.parse(request.body);
    if (rooms.verbatimDays(db) !== days) {
      rooms.setVerbatimDays(db, days);
      memories.logParentAction(db, session.parentId, 'retention-changed', String(days), now());
    }
    rooms.purgeVerbatim(db, now());
    return { ok: true };
  });

  /** Switches the second check of every message on or off (section 10.1). It costs a model call per message. */
  app.put('/api/parent/second-check', async (request) => {
    requireParent(request);
    rooms.setSecondCheck(db, secondCheckInput.parse(request.body).on);
    return { ok: true };
  });

  /** Takes the button that reads a bubble aloud away from every room, or puts it back (section 15.4). */
  app.put('/api/parent/read-aloud', async (request) => {
    requireParent(request);
    rooms.setReadAloud(db, readAloudInput.parse(request.body).on);
    return { ok: true };
  });

  /**
   * Sets the address that is called when a serious note is stored (section 11.4). The address is
   * kept sealed and never sent back: the parent area shows scheme and host.
   */
  app.put('/api/parent/webhook', async (request): Promise<WebhookState> => {
    const session = requireParent(request);
    const { url, language } = webhookInput.parse(request.body);
    try {
      webhook.set(url, language);
    } catch (error) {
      if (error instanceof WebhookAddressError) throw new HttpError(400, 'invalid_address', error.message);
      throw error;
    }
    const state = webhook.state();
    // From here on something leaves the instance. Every parent of the household can see who set that up.
    memories.logParentAction(db, session.parentId, 'webhook-set', state.target ?? '', now());
    return state;
  });

  app.delete('/api/parent/webhook', async (request): Promise<WebhookState> => {
    const session = requireParent(request);
    const { target } = webhook.state();
    webhook.clear();
    if (target !== null) memories.logParentAction(db, session.parentId, 'webhook-removed', target, now());
    return webhook.state();
  });

  /** Calls the address once, so that parents see the message arrive where they expect it. */
  app.post('/api/parent/webhook/test', throttled, async (request): Promise<WebhookState> => {
    requireParent(request);
    if ((await webhook.test()) === null) throw new HttpError(409, 'no_webhook', 'No address is set.');
    return webhook.state();
  });

  /**
   * Sets the country whose helpline the child view shows after a serious worry (section 10.5).
   * Only countries with a checked entry can be set. null: the card points to trusted people only.
   */
  app.put('/api/parent/helpline', async (request) => {
    requireParent(request);
    const { country } = helplineInput.parse(request.body);
    if (country !== null && !content.helplines.has(country)) {
      throw new HttpError(404, 'not_found', 'There is no checked helpline for this country.');
    }
    rooms.setHelplineCountry(db, country);
    return { ok: true };
  });

  /**
   * Sets the budget of a period in US dollars, with or without the stop, or lifts it with null
   * (section 11.3). Open rooms count anew at once: a budget that is reached sends the characters
   * to sleep, and one that has room again lets them stay up.
   */
  app.put('/api/parent/cost/budget', async (request): Promise<CostOverview> => {
    requireParent(request);
    costs.setBudget(db, budgetInput.parse(request.body).budget);
    hub.budgetChanged();
    return costNow();
  });

  /** Sets the day of the month on which a period begins. What was used does not change, only where it counts. */
  app.put('/api/parent/cost/start-day', async (request): Promise<CostOverview> => {
    requireParent(request);
    costs.setStartDay(db, startDayInput.parse(request.body).day);
    hub.budgetChanged();
    return costNow();
  });

  /**
   * Sets a price of the parents' own for one model, or goes back to the shipped table with null.
   * A local model and the demo cost nothing and take no price.
   */
  app.put('/api/parent/cost/prices', async (request): Promise<CostOverview> => {
    requireParent(request);
    const { provider, model, price } = priceInput.parse(request.body);
    if (content.prices[provider].free) {
      throw new HttpError(409, 'free_model', 'Models of this provider cost nothing.');
    }
    costs.setOwnPrice(db, provider, model, price);
    hub.budgetChanged();
    return costNow();
  });

  app.delete<{ Params: { kind: string } }>('/api/parent/notices/:kind', async (request) => {
    requireParent(request);
    rooms.deleteNotice(db, request.params.kind);
    return { ok: true };
  });

  /** Parents are equal administrators, so one can remove another. Nobody removes themselves: one account always remains. */
  app.delete<{ Params: { id: string } }>('/api/parent/parents/:id', async (request) => {
    const session = requireParent(request);
    if (request.params.id === session.parentId) {
      throw new HttpError(409, 'own_account', 'You cannot remove your own account.');
    }
    if (!store.deleteParent(db, request.params.id))
      throw new HttpError(404, 'not_found', 'This parent account does not exist.');
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/api/parent/passkeys/:id', async (request) => {
    const session = requireParent(request);
    const own = store.listPasskeys(db, session.parentId);
    if (!own.some((passkey) => passkey.id === request.params.id)) {
      throw new HttpError(404, 'not_found', 'This passkey does not belong to your account.');
    }
    if (own.length === 1) throw new HttpError(409, 'last_passkey', 'This is your only passkey. Add another one first.');
    store.deletePasskey(db, request.params.id);
    return { ok: true };
  });

  app.post('/api/parent/children', async (request) => {
    requireParent(request);
    const input = childInput.parse(request.body);
    if (store.listChildren(db).length >= MAX_CHILDREN) {
      throw new HttpError(409, 'limit_reached', `An instance holds at most ${MAX_CHILDREN} child profiles.`);
    }
    return store.createChild(db, input, now());
  });

  app.put<{ Params: { id: string } }>('/api/parent/children/:id', async (request) => {
    requireParent(request);
    const child = store.updateChild(db, request.params.id, childInput.parse(request.body));
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    // An open room still holds the old language and reading level. It closes, and the next visit starts fresh.
    hub.close(child.id);
    return child;
  });

  /**
   * Sets the characters a child is not to use (specification section 6.1). At least three must stay
   * allowed. Whoever is excluded leaves the child's room, which fills up again if it gets too small.
   */
  app.put<{ Params: { id: string } }>('/api/parent/children/:id/exclusions', async (request): Promise<ChildRoom> => {
    requireParent(request);
    const child = store.findChild(db, request.params.id);
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    const { excluded } = exclusionsInput.parse(request.body);
    if (!exclusionsAllowed(content, excluded)) {
      throw new HttpError(409, 'too_few_characters', 'At least three characters must stay allowed.');
    }
    // The cast is written down as it is from now on, so a character that is allowed again later does not walk back in by itself.
    const chosen = rooms.getRoomSetup(db, child.id).cast;
    rooms.saveExclusions(db, child.id, excluded, resolveCast(content, chosen, excluded));
    hub.restage(child.id);
    return childRoom(child.id);
  });

  /**
   * Sets the kinds of quests the characters do not offer to a child (section 8.2). All six may be
   * off: then the room is conversation only. A quest of such a kind that is under way ends quietly.
   */
  app.put<{ Params: { id: string } }>('/api/parent/children/:id/quest-types', async (request): Promise<ChildRoom> => {
    requireParent(request);
    const child = store.findChild(db, request.params.id);
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    const { off } = questTypesInput.parse(request.body);
    questRuns.setQuestTypesOff(db, child.id, off);
    hub.find(child.id)?.questTypesChanged();
    return childRoom(child.id);
  });

  /**
   * Sets how long a child may be in the room per day (section 4.6), or lifts the limit with null.
   * An open room counts anew at once: with less time than was used, the characters say good night.
   */
  app.put<{ Params: { id: string } }>('/api/parent/children/:id/day-limit', async (request): Promise<ChildRoom> => {
    requireParent(request);
    const child = store.findChild(db, request.params.id);
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    rooms.setDayLimit(db, child.id, dayLimitInput.parse(request.body).minutes);
    hub.dayChanged(child.id);
    return childRoom(child.id);
  });

  /**
   * Gives a child DAY_EXTENSION more minutes for the day that is running. Tomorrow the limit is
   * what it was. It is logged with the account, because the other parent may wonder where the time went.
   */
  app.post<{ Params: { id: string } }>(
    '/api/parent/children/:id/day-limit/extend',
    async (request): Promise<ChildRoom> => {
      const session = requireParent(request);
      const child = store.findChild(db, request.params.id);
      if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
      const before = rooms.dayLimit(db, child.id, now()).extra;
      if (rooms.extendDay(db, child.id, DAY_EXTENSION, now()) > before) {
        memories.logParentAction(db, session.parentId, 'day-extended', child.nickname, now());
        hub.dayChanged(child.id);
      }
      return childRoom(child.id);
    },
  );

  /**
   * The characters forget what they know about the child (section 7.4): episodes, facts, threads
   * and notes go. The history in the child view stays. An open room closes first, and its session
   * leaves no digest behind.
   */
  app.post<{ Params: { id: string } }>('/api/parent/children/:id/memory/reset', async (request) => {
    const session = requireParent(request);
    const child = store.findChild(db, request.params.id);
    if (!child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    hub.close(child.id);
    memories.resetMemory(db, child.id, now());
    memories.logParentAction(db, session.parentId, 'memory-reset', child.nickname, now());
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/api/parent/children/:id', async (request) => {
    const session = requireParent(request);
    const child = store.findChild(db, request.params.id);
    hub.close(request.params.id);
    const removed = tx(db, () => {
      rooms.detachUsage(db, request.params.id);
      return store.deleteChild(db, request.params.id);
    });
    if (!removed || !child) throw new HttpError(404, 'not_found', 'This child profile does not exist.');
    memories.logParentAction(db, session.parentId, 'profile-deleted', child.nickname, now());
    return { ok: true };
  });

  app.post('/api/parent/invitations', async (request): Promise<Invitation> => {
    const session = requireParent(request);
    const input = invitationInput.parse(request.body);
    const token = randomToken(24);
    const payload: InvitePayload = { kind: input.kind, parentId: session.parentId };
    store.createToken(db, 'invite', token, payload, store.TOKEN_TTL, now());
    // The token sits in the fragment, which browsers never send to a server, so it stays out of every log.
    const key = input.kind === 'parent' ? 'invite' : 'passkey';
    return { url: `${config.origin}/#${key}=${token}`, expiresAt: now() + store.TOKEN_TTL };
  });

  app.post('/api/parent/pairing-codes', async (request): Promise<PairingCode> => {
    requireParent(request);
    const input = pairingInput.parse(request.body);
    const code = humanCode(2);
    const payload: PairPayload = { childIds: input.childIds, label: input.label };
    store.createToken(db, 'pair', code, payload, store.TOKEN_TTL, now());
    return { code, url: `${config.origin}/#pair=${code}`, expiresAt: now() + store.TOKEN_TTL };
  });

  /** Pairs the browser the parent is using right now. */
  app.post('/api/parent/devices', async (request, reply) => {
    requireParent(request);
    const input = pairingInput.parse(request.body);
    startDeviceSession(request, reply, input);
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/api/parent/devices/:id', async (request) => {
    const session = requireParent(request);
    const device = store.listDevices(db, now(), null).find((entry) => entry.id === request.params.id);
    if (!store.revokeDevice(db, request.params.id)) throw new HttpError(404, 'not_found', 'This device is not paired.');
    memories.logParentAction(db, session.parentId, 'device-revoked', device?.label ?? '', now());
    return { ok: true };
  });

  /* -------------------------------------------------------- providers and models */

  const providerOf = (value: string): ProviderId => {
    if (!(PROVIDERS as readonly string[]).includes(value)) {
      throw new HttpError(404, 'not_found', 'This provider is not known.');
    }
    return value as ProviderId;
  };

  app.get('/api/parent/llm', async (request): Promise<LlmSettings> => {
    requireParent(request);
    return llm.settings();
  });

  /** The key is stored encrypted and never leaves the server again, not even towards the parent area. */
  app.put<{ Params: { provider: string } }>('/api/parent/llm/keys/:provider', async (request): Promise<LlmSettings> => {
    requireParent(request);
    const provider = providerOf(request.params.provider);
    const status = llm.settings().providers.find((entry) => entry.id === provider);
    if (!status?.needsKey) throw new HttpError(400, 'invalid_input', 'This provider takes no key.');
    llm.storeKey(provider, providerKeyInput.parse(request.body).key);
    return llm.settings();
  });

  app.delete<{ Params: { provider: string } }>(
    '/api/parent/llm/keys/:provider',
    async (request): Promise<LlmSettings> => {
      requireParent(request);
      llm.removeKey(providerOf(request.params.provider));
      return llm.settings();
    },
  );

  /**
   * Parents are administrators, and the address of the local model server is theirs to set.
   * The server will send requests there, so only a parent session may change it.
   */
  app.put('/api/parent/llm/ollama', async (request): Promise<LlmSettings> => {
    requireParent(request);
    const baseUrl = normalizeBaseUrl(ollamaInput.parse(request.body).baseUrl);
    if (!baseUrl) throw new HttpError(400, 'invalid_input', 'This is not the address of a model server.');
    llm.setOllamaUrl(baseUrl);
    return llm.settings();
  });

  app.delete('/api/parent/llm/ollama', async (request): Promise<LlmSettings> => {
    requireParent(request);
    llm.setOllamaUrl(null);
    return llm.settings();
  });

  app.get<{ Params: { provider: string } }>(
    '/api/parent/llm/models/:provider',
    async (request): Promise<ModelInfo[]> => {
      requireParent(request);
      const provider = providerOf(request.params.provider);
      try {
        return await llm.models(provider);
      } catch (error) {
        const problem = error instanceof LlmFailure ? error.problem : 'other';
        if (problem === 'credentials') {
          throw new HttpError(400, 'provider_credentials', 'The provider did not accept the key.');
        }
        if (problem === 'unreachable') {
          throw new HttpError(502, 'provider_unreachable', 'The provider could not be reached.');
        }
        throw new HttpError(502, 'provider_error', 'The provider did not return a list of models.');
      }
    },
  );

  /** Saves the choice, then runs one test call. A failed test warns and does not undo the choice. */
  app.put('/api/parent/llm/selection', async (request): Promise<ModelTest> => {
    requireParent(request);
    const choice = modelChoiceInput.parse(request.body);
    if (!llm.settings().providers.find((entry) => entry.id === choice.provider)?.ready) {
      throw new HttpError(409, 'provider_not_ready', 'This provider is not set up yet.');
    }
    llm.select(choice);
    // A budget stop holds only while the model in use costs something.
    hub.budgetChanged();
    const result = await direct(llm, {
      cast: resolveCast(content, null, []).flatMap((id) => content.personas.get(id) ?? []),
      backdrop: resolveBackdrop(content, null),
      child: TEST_CHILD,
      now: now(),
      history: [],
      event: { type: 'session-start', firstVisit: true, awayMs: null },
      random: ctx.random ?? Math.random,
      task: 'test',
      usageChildId: null,
    });
    if (result.kind === 'aborted') return { ok: false, ms: 0, problem: 'other' };
    if (result.source === 'model') return { ok: true, ms: result.ms, problem: 'none' };
    const problem = result.problem === null || result.problem === 'aborted' ? 'other' : result.problem;
    return { ok: false, ms: result.ms, problem };
  });

  /** Back to the built-in fake with its prepared scenes. */
  app.delete('/api/parent/llm/selection', async (request): Promise<LlmSettings> => {
    requireParent(request);
    llm.select(null);
    hub.budgetChanged();
    return llm.settings();
  });

  /* ---------------------------------------------- invitations: parents, passkeys */

  app.post('/api/invitations/options', throttled, async (request) => {
    const input = invitationOptionsInput.parse(request.body);
    const invite = store.peekToken<InvitePayload>(db, 'invite', input.token, now());
    if (!invite) throw new HttpError(403, 'invalid_code', 'This invitation is no longer valid. Ask for a new link.');
    if (invite.kind === 'passkey') {
      const parent = store.findParent(db, invite.parentId);
      if (!parent) throw new HttpError(403, 'invalid_code', 'This invitation is no longer valid. Ask for a new link.');
      const options = await registrationOptions(
        { id: parent.webauthnUserId, name: parent.displayName },
        store.listPasskeys(db, parent.id),
      );
      return startFlow(
        {
          purpose: 'invite',
          challenge: options.challenge,
          token: input.token,
          kind: 'passkey',
          displayName: null,
          userId: parent.webauthnUserId,
          parentId: parent.id,
        },
        options,
      );
    }
    if (!input.displayName) throw new HttpError(400, 'invalid_input', 'A name for the new parent account is required.');
    const userId = randomToken(16);
    const options = await registrationOptions({ id: userId, name: input.displayName }, []);
    return startFlow(
      {
        purpose: 'invite',
        challenge: options.challenge,
        token: input.token,
        kind: 'parent',
        displayName: input.displayName,
        userId,
        parentId: null,
      },
      options,
    );
  });

  app.post('/api/invitations/verify', throttled, async (request, reply) => {
    const input = flowVerifyInput.parse(request.body);
    const flow = finishFlow(input.flowId, 'invite');
    const passkey = await verifyRegistration(input.response, flow.challenge);
    const parentId = tx(db, () => {
      if (!store.consumeToken(db, 'invite', flow.token, now())) {
        throw new HttpError(403, 'invalid_code', 'This invitation has already been used or has expired.');
      }
      const id =
        flow.parentId ??
        store.createParent(db, { displayName: flow.displayName ?? RP_NAME, webauthnUserId: flow.userId }, now());
      store.addPasskey(db, { ...passkey, parentId: id }, now());
      return id;
    });
    startParentSession(request, reply, parentId);
    return { ok: true, kind: flow.kind };
  });

  /* ------------------------------------------------------- pairing, child view */

  app.post('/api/pairing/redeem', throttled, async (request, reply): Promise<AppState> => {
    const input = pairingRedeemInput.parse(request.body);
    const payload = store.consumeToken<PairPayload>(db, 'pair', normalizeCode(input.code), now());
    if (!payload) throw new HttpError(403, 'invalid_code', 'This pairing code is not valid or has expired.');
    startDeviceSession(request, reply, payload);
    const profiles = store.listChildren(db).filter((child) => payload.childIds.includes(child.id));
    return { setupNeeded: false, profiles: profiles.map(({ id, nickname, avatar }) => ({ id, nickname, avatar })) };
  });

  /* ------------------------------------------------------------------- the room */

  type RoomRequest = FastifyRequest<{ Params: { childId: string } }>;

  /** A device session opens the rooms of its unlocked profiles and nothing else. */
  function roomChild(request: RoomRequest): Child {
    const device = currentDevice(request);
    if (!device) throw new HttpError(401, 'not_paired', 'This device is not paired.');
    const allowed = device.profiles.some((profile) => profile.id === request.params.childId);
    const child = allowed ? store.findChild(db, request.params.childId) : null;
    if (!child) throw new HttpError(404, 'not_found', 'This profile is not unlocked on this device.');
    return child;
  }

  /** Only the connection that owns the room may act in it. An older one has been told that it lost the room. */
  function ownedRoom(request: RoomRequest, connection: string): Room {
    const room = hub.find(roomChild(request).id);
    if (!room?.isOwner(connection)) {
      throw new HttpError(409, 'room_moved', 'This room is open somewhere else or has been closed.');
    }
    return room;
  }

  /** What the room looks like right now. Looking does not start a session; opening the event stream does. */
  app.get('/api/room/:childId', async (request: RoomRequest): Promise<RoomSnapshot> => {
    return hub.snapshotOf(roomChild(request));
  });

  /**
   * The live channel of a room as server-sent events. Opening it enters the room: the first visit
   * of a session starts the greeting, and a second device takes the room over from the first.
   */
  app.get('/api/room/:childId/events', (request: RoomRequest, reply) => {
    const child = roomChild(request);
    const asleep = hub.asleep(child.id);
    const room = asleep ? null : hub.enter(child);
    reply.hijack();
    const stream = reply.raw;
    stream.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      // Tells nginx-style proxies to pass events on at once instead of collecting them.
      'X-Accel-Buffering': 'no',
    });
    if (room === null) {
      // The day's time is used up: nobody enters, so no session starts and no model is asked
      // (section 4.6). The page gets the sleeping room to show and asks again later.
      const night: RoomEvent = { type: 'night', snapshot: hub.snapshotOf(child) };
      stream.end(`data: ${JSON.stringify(night)}\n\n`);
      return;
    }
    const subscriber: Subscriber = {
      id: randomToken(18),
      send(event: RoomEvent) {
        if (!stream.writableEnded) stream.write(`data: ${JSON.stringify(event)}\n\n`);
      },
      close() {
        if (!stream.writableEnded) stream.end();
      },
    };
    const heartbeat = setInterval(() => {
      if (!stream.writableEnded) stream.write(': still here\n\n');
    }, HEARTBEAT);
    heartbeat.unref();
    stream.on('close', () => {
      clearInterval(heartbeat);
      room.detach(subscriber);
    });
    room.attach(subscriber);
  });

  app.post('/api/room/:childId/messages', messageLimit, async (request: RoomRequest) => {
    const input = roomMessageInput.parse(request.body);
    // Sums that are not well-formed never turn a message away. A meter that sends them is broken,
    // though, and nobody would notice: the log says so.
    if (input.typing === undefined && (request.body as { typing?: unknown } | null)?.typing != null)
      request.log.warn('typing sums were not well-formed and are left out');
    const message = ownedRoom(request, input.connection).message(input.text, input.to, input.typing);
    if (!message) throw new HttpError(400, 'invalid_input', 'The message is empty.');
    return { id: message.id };
  });

  app.post('/api/room/:childId/typing', signalLimit, async (request: RoomRequest) => {
    const input = roomTypingInput.parse(request.body);
    ownedRoom(request, input.connection).keystroke(input.hasText);
    return { ok: true };
  });

  app.post('/api/room/:childId/reactions', signalLimit, async (request: RoomRequest) => {
    const input = roomReactionInput.parse(request.body);
    if (!ownedRoom(request, input.connection).react(input.messageId, input.emoji)) {
      throw new HttpError(404, 'not_found', 'This line cannot be marked.');
    }
    return { ok: true };
  });

  app.post('/api/room/:childId/visibility', signalLimit, async (request: RoomRequest) => {
    const input = roomVisibilityInput.parse(request.body);
    ownedRoom(request, input.connection).setVisible(input.visible);
    return { ok: true };
  });

  /** The picture board was opened, or closed without a choice. While it is open, no new bubble appears behind it. */
  app.post('/api/room/:childId/board', signalLimit, async (request: RoomRequest) => {
    const input = roomBoardInput.parse(request.body);
    if (!ownedRoom(request, input.connection).board(input.open)) {
      throw new HttpError(409, 'not_on_offer', 'There is no picture board in this room yet.');
    }
    return { ok: true };
  });

  /**
   * The child's choice on the picture board: a place and a cast. Both are identifiers of shipped
   * content, checked against what is on offer for this child. No text of the child is involved.
   */
  app.post('/api/room/:childId/move', messageLimit, async (request: RoomRequest) => {
    const input = roomMoveInput.parse(request.body);
    if (!ownedRoom(request, input.connection).move(input.backdrop, input.cast)) {
      throw new HttpError(409, 'not_on_offer', 'This place or one of these characters is not on offer.');
    }
    return { ok: true };
  });

  /** The star shop was opened or closed (section 8.4). While it is open, no new bubble appears behind it. */
  app.post('/api/room/:childId/shop', signalLimit, async (request: RoomRequest) => {
    const input = roomShopInput.parse(request.body);
    ownedRoom(request, input.connection).shop(input.open);
    return { ok: true };
  });

  /**
   * The child spends stars: on a thing of the star shop, or on a place of the picture board. Both
   * are identifiers of shipped content, and the price is the one the server knows.
   */
  app.post('/api/room/:childId/buy', messageLimit, async (request: RoomRequest) => {
    const input = roomBuyInput.parse(request.body);
    const result = ownedRoom(request, input.connection).buy(input.kind, input.id);
    if (result === 'too-few-stars') throw new HttpError(409, 'too_few_stars', 'There are not enough stars for this.');
    if (result !== 'bought') throw new HttpError(409, 'not_on_offer', 'This is not on offer, or it is bought already.');
    return { ok: true };
  });

  /** Where something the child owns goes: a decoration into the room, an accessory onto a character, or away. */
  app.post('/api/room/:childId/use', signalLimit, async (request: RoomRequest) => {
    const input = roomUseInput.parse(request.body);
    if (!ownedRoom(request, input.connection).use(input.thing, input.by)) {
      throw new HttpError(409, 'not_on_offer', 'This cannot be put there.');
    }
    return { ok: true };
  });

  app.post('/api/room/:childId/leave', async (request: RoomRequest) => {
    const input = roomLeaveInput.parse(request.body);
    ownedRoom(request, input.connection).end('left');
    return { ok: true };
  });

  /* ------------------------------------------------------------- web interface */

  if (config.webRoot) {
    await app.register(fastifyStatic, {
      root: config.webRoot,
      setHeaders(reply, path) {
        // Vite puts a content hash into every file name below assets/, so those may be cached for good.
        const hashed = path.includes('/assets/');
        reply.header('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && !request.url.startsWith('/api/')) {
        return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
      }
      return reply.status(404).send({ error: 'not_found', message: 'Not found.' });
    });
  } else {
    app.setNotFoundHandler((_request, reply) => reply.status(404).send({ error: 'not_found', message: 'Not found.' }));
  }

  return app;
}
