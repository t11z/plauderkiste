/**
 * The room as server and browser see it: scene format, history entries and the events of the
 * live channel (specification sections 4 and 5). No runtime dependencies.
 */
import type { SleepReason } from './cost.ts';
import type { Child, Language, ReadingLevel } from './index.ts';
import type { Voice } from './sound.ts';

/** The five reactions of the product. Nothing else is ever stored or shown as a reaction. */
export const EMOJIS = ['👍', '❤️', '😂', '😮', '😢'] as const;
export type Emoji = (typeof EMOJIS)[number];

/** Fixed topic list of the assessment, so that no free text reaches the parent area (section 10.2). */
export const TOPICS = [
  'friends',
  'school',
  'fear',
  'sadness',
  'grief',
  'illness',
  'bullying',
  'family',
  'body',
  'violence',
  'self-harm',
  'strangers',
  'other',
] as const;
export type TopicId = (typeof TOPICS)[number];

/** These topics count as serious in code, whatever the model says (section 5.5). */
export const ALWAYS_SERIOUS_TOPICS: readonly TopicId[] = ['violence', 'self-harm', 'strangers'];

export const ASSESSMENT_LEVELS = ['none', 'mild', 'serious'] as const;
export type AssessmentLevel = (typeof ASSESSMENT_LEVELS)[number];

export const QUEST_STATES = ['none', 'offered', 'active', 'declined'] as const;
export type QuestState = (typeof QUEST_STATES)[number];

/** The six kinds of quests in the catalogue (Appendix A). Parents can switch each off per child. */
export const QUEST_TYPES = ['telling', 'inventing', 'explaining', 'word-games', 'together', 'planning'] as const;
export type QuestType = (typeof QUEST_TYPES)[number];

export type PersonaId = string;
/** Who a line is meant for: the child, one of the characters, or nobody in particular. */
export type Addressee = 'child' | PersonaId | null;

/** What the director returns for one conversational step (section 5.2). */
export type Scene = {
  bubbles: Array<{ speaker: PersonaId; text: string; to: Addressee }>;
  reactions: Array<{ by: PersonaId; emoji: Emoji }>;
  quest: { state: QuestState; contributionCounts: boolean };
  assessment: {
    level: AssessmentLevel;
    topic: TopicId | null;
    homeRelated: boolean;
    paraphrase: string | null;
  };
};

/** Limits per reading level (section 4.2). wordMs is the base time one word takes to appear. */
export const READING: Record<ReadingLevel, { bubbleChars: number; maxBubbles: number; wordMs: number }> = {
  1: { bubbleChars: 80, maxBubbles: 2, wordMs: 520 },
  2: { bubbleChars: 110, maxBubbles: 3, wordMs: 400 },
  3: { bubbleChars: 140, maxBubbles: 3, wordMs: 300 },
};

export const MESSAGE_MAX_LENGTH = 500;
export const CAST_MIN = 3;
export const CAST_MAX = 7;

export const splitWords = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/** The time each word of a bubble takes to appear: longer words and sentence ends take longer. */
export function wordTimes(text: string, level: ReadingLevel): number[] {
  const base = READING[level].wordMs;
  return splitWords(text).map((word) => {
    let time = base * (0.55 + Math.min(word.length, 12) * 0.075);
    if (/[.!?…]$/.test(word)) time += base * 0.7;
    else if (/[,:;]$/.test(word)) time += base * 0.35;
    return time;
  });
}

/** How long a bubble takes to fill, so server and browser agree on when the next one may follow. */
export function revealDuration(text: string, level: ReadingLevel): number {
  return Math.round(wordTimes(text, level).reduce((sum, time) => sum + time, 0));
}

/** Time to finish reading a bubble before the next one starts. Grows with the length of the text. */
export function readingPause(text: string, level: ReadingLevel): number {
  return Math.round(700 + text.length * READING[level].wordMs * 0.035);
}

/** A character as the child view needs it. Everything else on the persona card stays on the server. */
export type Character = {
  id: PersonaId;
  /** Shown name in the play language, for example "Käpt'n Knurr". */
  name: string;
  /** Short description for the history and for screen readers, for example "bear, baker". */
  role: string;
  /** Which drawing to use. */
  rig: string;
  /** How the character sounds when it babbles (section 15.4). */
  voice: Voice;
};

export type BackdropId = string;

/** A backdrop as the child view needs it. Description and occasions stay on the server. */
export type Place = {
  id: BackdropId;
  /** Shown name in the play language, for example "Backstube". */
  name: string;
  /** Which drawing to use. */
  art: string;
  /** Price in stars. 0 for the places that are free. */
  price: number;
  /** The child may play here: the place is free, or the child opened it with stars (section 8.4). */
  open: boolean;
};

/** What the picture board offers the child (section 4.8). */
export type Board = {
  places: Place[];
  /** Everyone the child may seat: the shipped characters that the parents have not excluded. */
  characters: Character[];
  /** The signpost has never been opened. It wiggles until it has been. */
  fresh: boolean;
};

/** What stars can be spent on in the star shop (section 8.4). */
export const THING_KINDS = ['decoration', 'accessory', 'sticker'] as const;
export type ThingKind = (typeof THING_KINDS)[number];

/** Where a decoration goes. Every place has each of these spots exactly once (section 15.3). */
export const DECOR_SPOTS = ['sky', 'hang', 'perch'] as const;
export type DecorSpot = (typeof DECOR_SPOTS)[number];

/** Where a character wears an accessory. Every drawing of a character has each of these exactly once. */
export const WEAR_SLOTS = ['top', 'eyes', 'neck'] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];

export type ThingId = string;

/** Something from the star shop, as the child view needs it. The drawing is found by the identifier. */
export type Thing = {
  id: ThingId;
  /** Shown name in the play language, for example "Lampion". */
  name: string;
  /** Price in stars. */
  price: number;
} & ({ kind: 'decoration'; spot: DecorSpot } | { kind: 'accessory'; slot: WearSlot } | { kind: 'sticker' });

/** Stands for the room where a decoration is said to be in use. No character has this identifier. */
export const IN_THE_ROOM = 'room';

/** The star shop of a child: what there is, what the child has, and where it is right now (section 8.4). */
export type Shop = {
  /** Everything on offer, in the order of the shelves. */
  things: Thing[];
  /** What the child has bought. Stickers are in the album from then on. */
  owned: ThingId[];
  /** Decoration that is out in the room: one per spot at most. It is there in every place. */
  placed: ThingId[];
  /** Who wears what: a character wears one accessory at most, and an accessory is worn by one character. */
  worn: Record<PersonaId, ThingId>;
};

/** A helpline for children, as the child view shows it (section 10.5). */
export type Helpline = { name: string; number: string };
/**
 * The calm card that appears after a serious worry. entry is null where the parents set no
 * country or their country has no checked helpline: the card then points to trusted people only.
 */
export type HelplineCard = { entry: Helpline | null };

export type RoomReaction = { by: 'child' | PersonaId; emoji: Emoji };

export type RoomMessage = {
  id: string;
  at: number;
  author: 'child' | PersonaId;
  text: string;
  to: Addressee;
  reactions: RoomReaction[];
};

/**
 * waiting: nothing happens, the child may write. thinking: the director is working.
 * playing: a scene is being shown. resting: the provider failed repeatedly and the characters take a break.
 */
export type RoomPhase = 'waiting' | 'thinking' | 'playing' | 'resting';

export type RoomSnapshot = {
  child: Child;
  language: Language;
  /** Where the room plays. */
  place: Place;
  cast: Character[];
  /** Everyone who can appear in the history, also those who are not in the room right now. */
  characters: Character[];
  /** null on the first visit, which has no signpost. */
  board: Board | null;
  history: RoomMessage[];
  phase: RoomPhase;
  /** Set once a serious worry came up in this session. The card stays until the session ends. */
  helpline: HelplineCard | null;
  /** The stars the child has to spend. The only number the child view ever shows (section 4.7). */
  stars: number;
  shop: Shop;
  /** The parents left the button on that reads a bubble aloud (section 15.4). */
  readAloud: boolean;
  /**
   * Set while the room takes nothing in: today's time is used up (section 4.6) or the budget of the
   * period is (section 11.3), and the characters sleep. The child view never learns how much time
   * or money there is, only that it is over. It needs the reason for one thing: only a used-up day
   * ends tomorrow.
   */
  asleep: SleepReason | null;
};

export type RoomEvent =
  /** First event on every connection: the state to start from, and the id this connection signs its requests with. */
  | { type: 'ready'; connection: string; snapshot: RoomSnapshot }
  | { type: 'phase'; phase: RoomPhase }
  /** A new entry. For a character's line, revealMs says how long the bubble takes to fill. */
  | { type: 'message'; message: RoomMessage; revealMs: number }
  | { type: 'reaction'; messageId: string; by: 'child' | PersonaId; emoji: Emoji | null }
  /** Place, cast or what the board offers changed: the child moved, or the parents excluded a character. */
  | { type: 'stage'; place: Place; cast: Character[]; board: Board | null }
  /** A serious worry came up: the card with the helpline appears (section 10.3). */
  | { type: 'helpline'; card: HelplineCard }
  /** A quest was completed: earned is one to three, total what the child has now (section 8.3). */
  | { type: 'stars'; earned: number; total: number }
  /** The child bought something or moved it: what it has now, and the stars that are left (section 8.4). */
  | { type: 'shop'; stars: number; shop: Shop }
  /** The same profile was opened on another device, which now owns the room. */
  | { type: 'taken-over' }
  | { type: 'closed'; reason: 'left' | 'silence' }
  /** Today's time or the budget is used up, and the characters have gone to sleep (sections 4.6 and 11.3). */
  | { type: 'closed'; reason: 'limit'; sleep: SleepReason }
  /**
   * The only event of a channel that was opened when today's time was used up already: what the
   * sleeping room looks like. Nobody entered, and the channel closes after it.
   */
  | { type: 'night'; snapshot: RoomSnapshot };

/* ------------------------------------------------------------------ daily limit */

/** The daily limit a new profile starts with, in minutes (section 4.6). */
export const DEFAULT_DAY_LIMIT = 30;
/** What the parent area offers as a daily limit, in minutes. */
export const DAY_LIMIT_OPTIONS = [10, 15, 20, 30, 45, 60, 90, 120] as const;
/** What one press of "more time today" adds, in minutes. */
export const DAY_EXTENSION = 15;
/** The most that parents can add to one day, in minutes. */
export const MAX_DAY_EXTRA = 240;

/** A child's time in the room today, in whole minutes (section 4.6). Only the parent area sees it. */
export type DayBudget = {
  /** The daily limit, or null if the parents set none. */
  limit: number | null;
  /** What the parents added for today. */
  extra: number;
  /** How long the child has been in the room today, a visit that is running included. */
  used: number;
};
