/**
 * What the server itself says in a play language, apart from the content files: fixed lines that
 * must not depend on a model, the one message that leaves the instance, and the lines of the demo
 * mode. One file per language, so that a translator gets one list.
 */

export type Line = { by: 0 | 1; to: 'child' | 'other' | null; text: string };
/** The prepared lines of the demo mode (specification section 13.1). They say openly that they are prepared. */
export type Lines = {
  first: Line[];
  back: Line[];
  /** Replaces the first line of the greeting when an earlier visit is remembered. */
  remembered: Line;
  /** What the prepared digest writes down. It says openly that no model summarised anything. */
  episode: string;
  parentTopic: string;
  /** Replaces the second line of the greeting on the day the signpost is new. */
  signpost: Line;
  arrived: Line[];
  /** The second line of an arrival when the second speaker is new in the room. */
  newcomer: Line;
  /** Something new from the star shop is in the room. */
  decorated: Line[];
  /** A character has something new on. It speaks first. */
  worn: Line[];
  wrote: Line[][];
  idle: Line[][];
  reaction: Line[];
  /** The last line of a scene once the characters begin to say goodbye for the day. */
  winding: Line;
  /** What the character that leads a quest says as it goes along. The offer itself comes from the catalogue. */
  quest: {
    taken: string;
    next: string;
    done: string;
    wordsDone: string;
    wordsOpen: string;
    wordsAgain: string;
    right: string;
    again: string;
    told: string;
    roundsDone: string;
    answer: string;
  };
};

export type ServerTexts = {
  /**
   * The one sentence every child reads on the first visit: the characters do not keep big worries
   * to themselves (specification sections 4.1 and 10.3). It is fixed text and not left to the
   * model, because a measurement run showed a model greeting without it. Short enough for reading
   * level 1.
   */
  parentsNotice: string;
  /**
   * What a character says when the day's time is used up (section 4.6). Fixed text, because it is
   * the last word of the day and must not depend on a model that may be failing. It names no
   * clock, no limit and no parents: the characters are tired, and tomorrow they are back. It does
   * not say "good night" either, because the day's time may be used up at three in the afternoon.
   * There is more than one line, because a child that still writes is answered and then hears it
   * again.
   */
  goodnight: readonly string[];
  /**
   * The same last word when the budget of the period is used up (section 11.3). Nobody knows when
   * the characters are back, so these lines promise no tomorrow.
   */
  goodbye: readonly string[];
  /** What the webhook call says (section 11.4): that a note is waiting, and nothing else. */
  webhook: string;
  demo: Lines;
};
