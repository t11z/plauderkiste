/**
 * Constants and types shared by server and web interface. This entry point has no runtime
 * dependencies, so the web bundle stays small; the validation schemas live in "./schemas".
 */
import type { CostOverview } from './cost.ts';
import type { ChildSummary, ParentActionEntry } from './report.ts';
import type { BackdropId, Character, DayBudget, Helpline, PersonaId, Place, QuestType } from './room.ts';
import type { ChildInput, InvitationKind } from './schemas.ts';

export type { ChildInput, InvitationKind };

/** Play languages of the product (specification section 14). */
export const LANGUAGES = ['de', 'en', 'fr', 'es', 'pt', 'ru', 'tr', 'it'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * The languages whose texts a native speaker has read (specification section 14). Every other one
 * is marked where a parent chooses it.
 */
export const PROOFREAD_LANGUAGES: readonly Language[] = ['de'];

/** How characters refer to the child; needed for grammatical gender in most play languages. */
export const FORMS_OF_ADDRESS = ['feminine', 'masculine', 'neutral'] as const;
export type FormOfAddress = (typeof FORMS_OF_ADDRESS)[number];

/** Built-in profile pictures. A child profile never holds a photo. */
export const AVATARS = ['star', 'rocket', 'sun', 'moon', 'leaf', 'fish', 'kite', 'cloud'] as const;
export type Avatar = (typeof AVATARS)[number];

export const READING_LEVELS = [1, 2, 3] as const;
export type ReadingLevel = (typeof READING_LEVELS)[number];

export const MAX_CHILDREN = 12;
export const NAME_MAX_LENGTH = 24;
export const LABEL_MAX_LENGTH = 40;

/** What the child view may know about a profile. */
export type ProfileCard = { id: string; nickname: string; avatar: Avatar };

export type Child = ProfileCard & {
  address: FormOfAddress;
  language: Language;
  readingLevel: ReadingLevel;
};

export type AppState = {
  /** No parent account exists yet; the setup code from the container log is required. */
  setupNeeded: boolean;
  /** Profiles this device is paired for, or null if the device is not paired. */
  profiles: ProfileCard[] | null;
};

export type ParentSummary = { id: string; displayName: string; passkeys: number; isYou: boolean };
/** One of the signed-in parent's own passkeys. The id is the credential id, which is not a secret. */
export type PasskeySummary = { id: string; createdAt: number; lastUsedAt: number | null };
export type DeviceSummary = {
  id: string;
  label: string;
  createdAt: number;
  lastSeenAt: number;
  childIds: string[];
  isThisDevice: boolean;
};
/** A system message for parents. It names a technical reason and never anything from a conversation. */
export type Notice = { kind: 'provider-failing'; at: number; detail: string };
/** A character as the parent area lists it, with its short introduction. */
export type CharacterCard = Character & { intro: string };
/** Where a child's room plays and who is in it, and whom the parents excluded (sections 6.1 and 11.1). */
export type ChildRoom = {
  childId: string;
  place: BackdropId;
  cast: PersonaId[];
  excluded: PersonaId[];
  /** The kinds of quests the parents switched off for this child (section 8.5). */
  questTypesOff: QuestType[];
  /** The daily limit and what is used of it today (section 4.6). */
  day: DayBudget;
};

export type ParentOverview = {
  parents: ParentSummary[];
  /** Passkeys of the parent who is looking at the overview. */
  passkeys: PasskeySummary[];
  children: Child[];
  /** One entry per child, in the order of the children. */
  rooms: ChildRoom[];
  /** Every shipped character and place, with texts in the language the overview was asked for. */
  characters: CharacterCard[];
  places: Place[];
  devices: DeviceSummary[];
  notices: Notice[];
  /** The country the parents set for the helpline card, and every country with a checked entry. */
  helpline: { country: string | null; entries: Array<Helpline & { country: string; verified: string }> };
  /** One entry per child, in the order of the children: the numbers the list shows at a glance. */
  summaries: ChildSummary[];
  /** Whether a serious note shows what the child wrote (section 10.3). Off unless the parents switch it on. */
  verbatimOnSerious: boolean;
  /** The newest actions of parents that had consequences, newest first (section 11.1). */
  actions: ParentActionEntry[];
  /** What the running period has cost and will probably cost (section 11.3). */
  cost: CostOverview;
  /** How many days what was said in the room is kept word for word (section 16.2). */
  verbatimDays: number;
  /** Whether a second model call assesses every message of a child (section 10.1). */
  secondCheck: boolean;
  webhook: WebhookState;
  /** Whether speech bubbles carry the button that reads them aloud (section 15.4). */
  readAloud: boolean;
};

/** How long the wording is kept unless the parents say otherwise, and the longest they can say. */
export const VERBATIM_DAYS_DEFAULT = 30;
export const VERBATIM_DAYS_MAX = 90;

/**
 * The parents' webhook for serious notes (section 11.4). The address can hold a secret, such as
 * the name of a topic, so only its scheme and host come back to the browser.
 */
export type WebhookState = {
  target: string | null;
  /** How the newest call went. status: what the server answered, null if it could not be reached. */
  last: { at: number; ok: boolean; status: number | null } | null;
};

export type Flow<TOptions = unknown> = { flowId: string; options: TOptions };
export type Invitation = { url: string; expiresAt: number };
export type PairingCode = { code: string; url: string; expiresAt: number };

/** Where the director's model runs. "fake" needs no key and returns prepared scenes. */
export const PROVIDERS = ['anthropic', 'openai', 'google', 'ollama', 'fake'] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export type ProviderStatus = {
  id: ProviderId;
  /** Whether the provider can be used right now: a key is present, or none is needed. */
  ready: boolean;
  /** Where the key comes from. A stored key is never sent back to the browser. */
  keySource: 'environment' | 'stored' | null;
  needsKey: boolean;
  /** Address of the local server, only for Ollama. */
  baseUrl: string | null;
  /** The provider's own page about use by minors, shown with the notice. */
  termsUrl: string | null;
};
export type ModelChoice = { provider: ProviderId; model: string };
export type ModelInfo = { id: string; name: string; recommended: boolean };
export type LlmSettings = { providers: ProviderStatus[]; selection: ModelChoice | null };
/** Outcome of the single test call that runs when a model is saved. It warns and never blocks. */
export type ModelTest = {
  ok: boolean;
  ms: number;
  problem: 'none' | 'format' | 'credentials' | 'unreachable' | 'other';
};

export type ApiError = { error: string; message: string };

export * from './cost.ts';
export * from './report.ts';
export * from './room.ts';
export * from './sound.ts';
export * from './text.ts';
export * from './typing.ts';
