import type { Emoji, Language, PersonaId } from '@plauderkiste/shared';
import type { QuestCue } from './quests.ts';

/** What makes the director write a scene (specification section 5.3, block 9). */
export type SceneEvent =
  /**
   * awayMs: how long ago the child was last in the room, null on the very first visit.
   * signpost: the signpost is new to the child, and a character points to it once.
   */
  | { type: 'session-start'; firstVisit: boolean; awayMs: number | null; signpost?: boolean }
  /** The child changed place or cast on the picture board. newcomers: who was not in the room before. */
  | { type: 'arrived'; placeChanged: boolean; newcomers: PersonaId[] }
  /**
   * The child came back from the star shop with something new in the room (section 8.4). thing: its
   * English name. wearer: the character that has it on, null for a decoration.
   */
  | { type: 'decorated'; thing: string; wearer: PersonaId | null }
  /** The child's messages are the last entries of the history. to: the character it clicked, if any. */
  | { type: 'child-wrote'; to: PersonaId | null }
  /** Nobody did anything for a while. count: which idle scene in a row this is, starting at 1. */
  | { type: 'idle'; count: number }
  /** The child marked a character's line with an emoji and wrote nothing afterwards. */
  | { type: 'reaction'; emoji: Emoji; author: PersonaId; text: string };

/** Enough for the built-in fake provider to write a prepared digest without reading the conversation. */
export type DigestHint = {
  kind: 'digest';
  childName: string;
  language: Language;
  /** The name of the place in the play language. */
  place: string;
  /** How many messages the child wrote in the session. */
  childLines: number;
};

/** Enough for the built-in fake provider to pick a prepared scene without reading the prompt. */
/** How near the end of the day's time a scene is (section 4.6). */
export type Closing = 'soon' | 'now';

export type SceneHint = {
  cast: { id: PersonaId; name: string }[];
  childName: string;
  language: Language;
  /** The name of the place in the play language. */
  place: string;
  /** Who is at home in the place and has the first word, if anyone of the room is. */
  host: PersonaId | null;
  /** Whether the event carries an occasion of the place. */
  occasion: boolean;
  /** The character that has been quiet for a while and gets a bubble in this scene, if there is one. */
  quiet: PersonaId | null;
  /** Where the newest remembered visit took place, by the name of the place in the play language. */
  lastVisit: string | null;
  /** What the scene is to do about a quest, if anything. */
  quest: QuestCue | null;
  /**
   * The day's time in the room is running out (section 4.6). soon: the characters begin to say
   * goodbye. now: it is used up, and this scene only answers what the child still wrote.
   */
  closing: Closing | null;
  event: SceneEvent;
  /** Number of messages shown so far. Rotates speakers and lines, so the fake is varied but not random. */
  turn: number;
};
