import type {
  ApiError,
  AppState,
  Budget,
  Child,
  ChildInput,
  ChildReport,
  ChildRoom,
  CostOverview,
  Emoji,
  Flow,
  Invitation,
  InvitationKind,
  Language,
  LlmSettings,
  ModelChoice,
  ModelInfo,
  ModelTest,
  PairingCode,
  ParentOverview,
  Price,
  ProviderId,
  QuestType,
  RoomSnapshot,
  TypingSums,
  WebhookState,
} from '@plauderkiste/shared';
import {
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import type { TextKey } from './i18n.tsx';

/** A failure with a code the interface can translate. */
export class Failure extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status = 0) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Failure('network');
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = (data as ApiError | null)?.error;
    throw new Failure(typeof code === 'string' ? code : 'generic', response.status);
  }
  return data as T;
}

/** Turns what the browser throws during a passkey ceremony into one of our codes. */
function passkeyFailure(error: unknown): Failure {
  if (error instanceof Failure) return error;
  const name = error instanceof Error ? error.name : '';
  if (name === 'InvalidStateError') return new Failure('passkey_exists');
  if (name === 'NotAllowedError' || name === 'AbortError') return new Failure('passkey_cancelled');
  return new Failure('generic');
}

async function register(optionsPath: string, verifyPath: string, input: unknown): Promise<void> {
  if (!browserSupportsWebAuthn()) throw new Failure('passkey_unsupported');
  const flow = await call<Flow<PublicKeyCredentialCreationOptionsJSON>>('POST', optionsPath, input);
  let response: Awaited<ReturnType<typeof startRegistration>>;
  try {
    response = await startRegistration({ optionsJSON: flow.options });
  } catch (error) {
    throw passkeyFailure(error);
  }
  await call('POST', verifyPath, { flowId: flow.flowId, response });
}

export type PairingInput = { childIds: string[]; label: string };

export const api = {
  state: () => call<AppState>('GET', '/api/state'),

  setup: (code: string, displayName: string) =>
    register('/api/setup/options', '/api/setup/verify', { code, displayName }),

  acceptInvitation: (token: string, displayName?: string) =>
    register('/api/invitations/options', '/api/invitations/verify', { token, displayName }),

  async signIn(): Promise<void> {
    if (!browserSupportsWebAuthn()) throw new Failure('passkey_unsupported');
    const flow = await call<Flow<PublicKeyCredentialRequestOptionsJSON>>('POST', '/api/auth/options');
    let response: Awaited<ReturnType<typeof startAuthentication>>;
    try {
      response = await startAuthentication({ optionsJSON: flow.options });
    } catch (error) {
      throw passkeyFailure(error);
    }
    await call('POST', '/api/auth/verify', { flowId: flow.flowId, response });
  },

  logout: () => call<{ ok: true }>('POST', '/api/auth/logout'),
  /** For the moment the page goes away: the request survives the page, a normal one may not. */
  logoutOnLeave: () => navigator.sendBeacon('/api/auth/logout'),

  /** language: the language names and introductions of characters and places come in. */
  overview: (language: string) =>
    call<ParentOverview>('GET', `/api/parent/overview?language=${encodeURIComponent(language)}`),
  /** Which characters a child may not put into its room. */
  setExclusions: (id: string, excluded: string[]) =>
    call<ChildRoom>('PUT', `/api/parent/children/${encodeURIComponent(id)}/exclusions`, { excluded }),
  /** The kinds of quests the characters do not offer to this child. */
  setQuestTypes: (id: string, off: QuestType[]) =>
    call<ChildRoom>('PUT', `/api/parent/children/${encodeURIComponent(id)}/quest-types`, { off }),
  /** The daily limit of a child in minutes, or null for none. It holds at once, also for today. */
  setDayLimit: (id: string, minutes: number | null) =>
    call<ChildRoom>('PUT', `/api/parent/children/${encodeURIComponent(id)}/day-limit`, { minutes }),
  /** More time for the day that is running. */
  extendDay: (id: string) => call<ChildRoom>('POST', `/api/parent/children/${encodeURIComponent(id)}/day-limit/extend`),
  createChild: (input: ChildInput) => call<Child>('POST', '/api/parent/children', input),
  updateChild: (id: string, input: ChildInput) =>
    call<Child>('PUT', `/api/parent/children/${encodeURIComponent(id)}`, input),
  removeChild: (id: string) => call('DELETE', `/api/parent/children/${encodeURIComponent(id)}`),
  /** Episodes, facts, threads and notes of the child go. The history in the room stays. */
  resetMemory: (id: string) => call('POST', `/api/parent/children/${encodeURIComponent(id)}/memory/reset`),
  /** What the parent area shows about one child. language: the language the names of the small games come in. */
  report: (id: string, language: string) =>
    call<ChildReport>(
      'GET',
      `/api/parent/children/${encodeURIComponent(id)}/report?language=${encodeURIComponent(language)}`,
    ),
  /** The notes about a child's worries have been read. */
  markNotesSeen: (id: string) => call('POST', `/api/parent/children/${encodeURIComponent(id)}/flags/seen`),
  /** Whether a serious note shows what the child wrote. */
  setVerbatim: (on: boolean) => call('PUT', '/api/parent/verbatim', { on }),
  /** How many days the wording of the conversations is kept. Zero: until the visit is over. */
  setRetention: (days: number) => call('PUT', '/api/parent/retention', { days }),
  /** Whether a second model call reads every message of a child for a worry. */
  setSecondCheck: (on: boolean) => call('PUT', '/api/parent/second-check', { on }),
  setReadAloud: (on: boolean) => call('PUT', '/api/parent/read-aloud', { on }),
  /** The address that is called when a serious note is stored, and the language of the sentence it gets. */
  setWebhook: (url: string, language: Language) => call<WebhookState>('PUT', '/api/parent/webhook', { url, language }),
  removeWebhook: () => call<WebhookState>('DELETE', '/api/parent/webhook'),
  /** Calls the address once, now. */
  testWebhook: () => call<WebhookState>('POST', '/api/parent/webhook/test'),
  /** The country whose helpline the child view shows after a serious worry, or null for none. */
  setHelplineCountry: (country: string | null) => call('PUT', '/api/parent/helpline', { country }),
  /** The budget of a period in US dollars, with or without the stop, or null for none. */
  setBudget: (budget: Budget | null) => call<CostOverview>('PUT', '/api/parent/cost/budget', { budget }),
  /** The day of the month on which a period begins. */
  setStartDay: (day: number) => call<CostOverview>('PUT', '/api/parent/cost/start-day', { day }),
  /** A price of the parents' own for one model, or null for the shipped one. */
  setPrice: (provider: string, model: string, price: Price | null) =>
    call<CostOverview>('PUT', '/api/parent/cost/prices', { provider, model, price }),
  removeParent: (id: string) => call('DELETE', `/api/parent/parents/${encodeURIComponent(id)}`),
  removePasskey: (id: string) => call('DELETE', `/api/parent/passkeys/${encodeURIComponent(id)}`),
  invite: (kind: InvitationKind) => call<Invitation>('POST', '/api/parent/invitations', { kind }),
  pairingCode: (input: PairingInput) => call<PairingCode>('POST', '/api/parent/pairing-codes', input),
  pairThisDevice: (input: PairingInput) => call('POST', '/api/parent/devices', input),
  unpairDevice: (id: string) => call('DELETE', `/api/parent/devices/${encodeURIComponent(id)}`),

  dismissNotice: (kind: string) => call('DELETE', `/api/parent/notices/${encodeURIComponent(kind)}`),

  llm: () => call<LlmSettings>('GET', '/api/parent/llm'),
  storeProviderKey: (provider: ProviderId, key: string) =>
    call<LlmSettings>('PUT', `/api/parent/llm/keys/${provider}`, { key }),
  removeProviderKey: (provider: ProviderId) => call<LlmSettings>('DELETE', `/api/parent/llm/keys/${provider}`),
  setOllamaUrl: (baseUrl: string) => call<LlmSettings>('PUT', '/api/parent/llm/ollama', { baseUrl }),
  clearOllamaUrl: () => call<LlmSettings>('DELETE', '/api/parent/llm/ollama'),
  models: (provider: ProviderId) => call<ModelInfo[]>('GET', `/api/parent/llm/models/${provider}`),
  /** Saves the choice and answers with the result of one test call. */
  selectModel: (choice: ModelChoice) => call<ModelTest>('PUT', '/api/parent/llm/selection', choice),
  clearModel: () => call<LlmSettings>('DELETE', '/api/parent/llm/selection'),

  redeemPairingCode: (code: string) => call<AppState>('POST', '/api/pairing/redeem', { code }),
  room: (childId: string) => call<RoomSnapshot>('GET', roomPath(childId)),
};

const roomPath = (childId: string, action = '') => `/api/room/${encodeURIComponent(childId)}${action}`;

/** The address of a room's live channel (server-sent events). Opening it enters the room. */
export const roomEventsPath = (childId: string) => roomPath(childId, '/events');

/** What a device does in a room it holds. connection comes with the "ready" event of the live channel. */
export const roomApi = (childId: string, connection: string) => ({
  /** typing: the sums of what was measured while the message was written (specification section 9.2). */
  say: (text: string, to: string | null, typing: TypingSums) =>
    call<{ id: string }>('POST', roomPath(childId, '/messages'), { connection, text, to, typing }),
  typing: (hasText: boolean) => call('POST', roomPath(childId, '/typing'), { connection, hasText }),
  react: (messageId: string, emoji: Emoji | null) =>
    call('POST', roomPath(childId, '/reactions'), { connection, messageId, emoji }),
  visible: (visible: boolean) => call('POST', roomPath(childId, '/visibility'), { connection, visible }),
  board: (open: boolean) => call('POST', roomPath(childId, '/board'), { connection, open }),
  move: (backdrop: string, cast: string[]) => call('POST', roomPath(childId, '/move'), { connection, backdrop, cast }),
  shop: (open: boolean) => call('POST', roomPath(childId, '/shop'), { connection, open }),
  buy: (kind: 'thing' | 'place', id: string) => call('POST', roomPath(childId, '/buy'), { connection, kind, id }),
  /** by: "room" puts a decoration out, a character's identifier puts an accessory on it, null puts either away. */
  use: (thing: string, by: string | null) => call('POST', roomPath(childId, '/use'), { connection, thing, by }),
  leave: () => call('POST', roomPath(childId, '/leave'), { connection }),
});

const KNOWN_ERRORS = new Set<string>([
  'network',
  'invalid_code',
  'invalid_input',
  'invalid_address',
  'flow_expired',
  'verification_failed',
  'rate_limited',
  'limit_reached',
  'last_passkey',
  'passkey_cancelled',
  'passkey_exists',
  'passkey_unsupported',
  'provider_credentials',
  'provider_unreachable',
  'provider_error',
  'provider_not_ready',
  'too_few_characters',
]);

export function errorKey(error: unknown): TextKey {
  const code = error instanceof Failure ? error.code : 'generic';
  return (KNOWN_ERRORS.has(code) ? `error.${code}` : 'error.generic') as TextKey;
}
