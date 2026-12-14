import type {
  ApiError,
  AppState,
  Child,
  ChildInput,
  Flow,
  Invitation,
  InvitationKind,
  PairingCode,
  ParentOverview,
  Room,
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

  overview: () => call<ParentOverview>('GET', '/api/parent/overview'),
  createChild: (input: ChildInput) => call<Child>('POST', '/api/parent/children', input),
  updateChild: (id: string, input: ChildInput) =>
    call<Child>('PUT', `/api/parent/children/${encodeURIComponent(id)}`, input),
  removeChild: (id: string) => call('DELETE', `/api/parent/children/${encodeURIComponent(id)}`),
  removeParent: (id: string) => call('DELETE', `/api/parent/parents/${encodeURIComponent(id)}`),
  removePasskey: (id: string) => call('DELETE', `/api/parent/passkeys/${encodeURIComponent(id)}`),
  invite: (kind: InvitationKind) => call<Invitation>('POST', '/api/parent/invitations', { kind }),
  pairingCode: (input: PairingInput) => call<PairingCode>('POST', '/api/parent/pairing-codes', input),
  pairThisDevice: (input: PairingInput) => call('POST', '/api/parent/devices', input),
  unpairDevice: (id: string) => call('DELETE', `/api/parent/devices/${encodeURIComponent(id)}`),

  redeemPairingCode: (code: string) => call<AppState>('POST', '/api/pairing/redeem', { code }),
  room: (childId: string) => call<Room>('GET', `/api/room/${encodeURIComponent(childId)}`),
};

const KNOWN_ERRORS = new Set<string>([
  'network',
  'invalid_code',
  'invalid_input',
  'flow_expired',
  'verification_failed',
  'rate_limited',
  'limit_reached',
  'last_passkey',
  'passkey_cancelled',
  'passkey_exists',
  'passkey_unsupported',
]);

export function errorKey(error: unknown): TextKey {
  const code = error instanceof Failure ? error.code : 'generic';
  return (KNOWN_ERRORS.has(code) ? `error.${code}` : 'error.generic') as TextKey;
}
