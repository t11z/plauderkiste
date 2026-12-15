import type { Emoji, Language, PersonaId } from '@plauderkiste/shared';

/** What makes the director write a scene (specification section 5.3, block 8). */
export type SceneEvent =
  /** awayMs: how long ago the child was last in the room, null on the very first visit. */
  | { type: 'session-start'; firstVisit: boolean; awayMs: number | null }
  /** The child's messages are the last entries of the history. to: the character it clicked, if any. */
  | { type: 'child-wrote'; to: PersonaId | null }
  /** Nobody did anything for a while. count: which idle scene in a row this is, starting at 1. */
  | { type: 'idle'; count: number }
  /** The child marked a character's line with an emoji and wrote nothing afterwards. */
  | { type: 'reaction'; emoji: Emoji; author: PersonaId; text: string };

/** Enough for the built-in fake provider to pick a prepared scene without reading the prompt. */
export type SceneHint = {
  cast: { id: PersonaId; name: string }[];
  childName: string;
  language: Language;
  event: SceneEvent;
  /** Number of messages shown so far. Rotates speakers and lines, so the fake is varied but not random. */
  turn: number;
};
