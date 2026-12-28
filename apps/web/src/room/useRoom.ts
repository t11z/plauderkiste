import type {
  Character,
  Emoji,
  ReadingLevel,
  RoomEvent,
  RoomMessage,
  RoomPhase,
  RoomSnapshot,
  TypingSums,
} from '@plauderkiste/shared';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { api, Failure, roomApi, roomEventsPath } from '../api.ts';
import { boxesCollide, bubbleBox, castSpots, rigOf } from './rigs.ts';
import type { Cue } from './sound.ts';

export type Mood = 'neutral' | 'happy' | 'amazed' | 'thinking' | 'caring' | 'asleep';
export type Gesture = 'wave' | 'hop' | 'nod' | 'giggle' | 'cheer';

/** A character's line on stage. revealMs is how long its words take to appear. */
export type StageBubble = { message: RoomMessage; revealMs: number };

/**
 * connecting: no live channel yet, or it broke and the browser is trying again.
 * moved: the profile was opened on another device. asleep: the session ended after a long silence,
 * and the child can wake everyone up. night: today's time is used up, and nobody wakes before
 * tomorrow or before the parents give more time.
 */
export type RoomStatus = 'connecting' | 'live' | 'moved' | 'asleep' | 'night';

export type RoomState = {
  status: RoomStatus;
  /** Signs this device's requests. Changes with every (re)connection. */
  connection: string | null;
  snapshot: RoomSnapshot | null;
  messages: RoomMessage[];
  phase: RoomPhase;
  /** At most two character lines, the older one first. */
  bubbles: StageBubble[];
  /** What the child wrote last. It stays until the scene that answers it is over. */
  childBubble: { message: RoomMessage; leaving: boolean } | null;
  /** The line whose words are appearing right now. */
  speaking: RoomMessage | null;
  /** The director has been working for a moment, and the characters show it. */
  pondering: boolean;
  /** Short moods after a reaction, by character. */
  flashes: Record<string, Mood>;
  /** Counts the times place or cast changed while this device was in the room: everyone arrives anew. */
  arrivals: number;
  /** Stars that were earned a moment ago and are being celebrated. id tells two celebrations apart. */
  starBurst: { earned: number; id: number } | null;
};

type Action =
  | { type: 'event'; event: RoomEvent }
  | { type: 'reconnecting' }
  | { type: 'ponder' }
  | { type: 'spoken'; id: string }
  | { type: 'board-seen' }
  | { type: 'burst-over'; id: number }
  | { type: 'flash'; id: string; mood: Mood | null };

const INITIAL: RoomState = {
  status: 'connecting',
  connection: null,
  snapshot: null,
  messages: [],
  phase: 'waiting',
  bubbles: [],
  childBubble: null,
  speaking: null,
  pondering: false,
  flashes: {},
  arrivals: 0,
  starBurst: null,
};

/** Two characters standing close cannot both keep a bubble: the older one would cover the newer. */
function wouldCollide(snapshot: RoomSnapshot | null, older: string, newer: string): boolean {
  if (!snapshot) return true;
  const spots = castSpots(snapshot.cast.length);
  const boxOf = (id: string) => {
    const index = snapshot.cast.findIndex((character) => character.id === id);
    const spot = spots[index];
    const character = snapshot.cast[index];
    return spot && character ? bubbleBox(spot, rigOf(character.rig)) : null;
  };
  const a = boxOf(older);
  const b = boxOf(newer);
  return !a || !b || boxesCollide(a, b);
}

function withReaction(message: RoomMessage, event: Extract<RoomEvent, { type: 'reaction' }>): RoomMessage {
  if (message.id !== event.messageId) return message;
  const others = message.reactions.filter((reaction) => reaction.by !== event.by);
  return { ...message, reactions: event.emoji ? [...others, { by: event.by, emoji: event.emoji }] : others };
}

function onEvent(state: RoomState, event: RoomEvent): RoomState {
  switch (event.type) {
    case 'ready':
      return {
        ...INITIAL,
        status: 'live',
        connection: event.connection,
        snapshot: event.snapshot,
        messages: event.snapshot.history,
        phase: event.snapshot.phase,
      };
    case 'phase': {
      const over = event.phase === 'waiting' || event.phase === 'resting';
      return {
        ...state,
        phase: event.phase,
        pondering: false,
        speaking: event.phase === 'playing' ? state.speaking : null,
        childBubble: state.childBubble && over ? { ...state.childBubble, leaving: true } : state.childBubble,
      };
    }
    case 'message': {
      const { message, revealMs } = event;
      const messages = [...state.messages, message];
      if (message.author === 'child') {
        return { ...state, messages, bubbles: [], speaking: null, childBubble: { message, leaving: false } };
      }
      const previous = state.bubbles.at(-1);
      const keep = previous && !wouldCollide(state.snapshot, previous.message.author, message.author) ? [previous] : [];
      return { ...state, messages, bubbles: [...keep, { message, revealMs }], speaking: message };
    }
    case 'reaction':
      return {
        ...state,
        messages: state.messages.map((message) => withReaction(message, event)),
        bubbles: state.bubbles.map((bubble) => ({ ...bubble, message: withReaction(bubble.message, event) })),
        childBubble: state.childBubble && {
          ...state.childBubble,
          message: withReaction(state.childBubble.message, event),
        },
      };
    case 'stage': {
      if (!state.snapshot) return state;
      const { place, cast, board } = event;
      const before = state.snapshot;
      const same =
        before.place.id === place.id &&
        before.cast.length === cast.length &&
        before.cast.every((character, index) => character.id === cast[index]?.id);
      return {
        ...state,
        snapshot: { ...before, place, cast, board },
        // Whoever spoke may have left, and those who stay stand somewhere else.
        bubbles: same ? state.bubbles : [],
        speaking: same ? state.speaking : null,
        arrivals: same ? state.arrivals : state.arrivals + 1,
      };
    }
    case 'helpline':
      // The card stays for the rest of the session. A device that joins later gets it with the snapshot.
      return state.snapshot ? { ...state, snapshot: { ...state.snapshot, helpline: event.card } } : state;
    case 'stars':
      if (!state.snapshot) return state;
      return {
        ...state,
        snapshot: { ...state.snapshot, stars: event.total },
        starBurst: { earned: event.earned, id: (state.starBurst?.id ?? 0) + 1 },
      };
    case 'shop':
      // Bought, put out, put on or put away: the room shows it at once.
      return state.snapshot
        ? { ...state, snapshot: { ...state.snapshot, stars: event.stars, shop: event.shop } }
        : state;
    case 'taken-over':
      return { ...state, status: 'moved', connection: null, speaking: null, pondering: false };
    case 'closed': {
      if (event.reason === 'left') return state;
      const quiet = { connection: null, speaking: null, pondering: false, bubbles: [], flashes: {} };
      return event.reason === 'limit'
        ? {
            ...state,
            ...quiet,
            status: 'night',
            childBubble: null,
            starBurst: null,
            // The reason decides what the sleeping room promises: tomorrow, or only a next time.
            snapshot: state.snapshot && { ...state.snapshot, asleep: event.sleep },
          }
        : { ...state, ...quiet, status: 'asleep' };
    }
    case 'night':
      return { ...INITIAL, status: 'night', snapshot: event.snapshot, messages: event.snapshot.history };
  }
}

function reduce(state: RoomState, action: Action): RoomState {
  switch (action.type) {
    case 'event':
      return onEvent(state, action.event);
    case 'reconnecting':
      return { ...state, status: 'connecting', connection: null, speaking: null, pondering: false };
    case 'ponder':
      return state.phase === 'thinking' ? { ...state, pondering: true } : state;
    case 'spoken':
      return state.speaking?.id === action.id ? { ...state, speaking: null } : state;
    case 'board-seen': {
      // The signpost stops wiggling the moment the board opens. The server notes the same.
      const { snapshot } = state;
      if (!snapshot?.board?.fresh) return state;
      return { ...state, snapshot: { ...snapshot, board: { ...snapshot.board, fresh: false } } };
    }
    case 'burst-over':
      return state.starBurst?.id === action.id ? { ...state, starBurst: null } : state;
    case 'flash': {
      const flashes = { ...state.flashes };
      if (action.mood) flashes[action.id] = action.mood;
      else delete flashes[action.id];
      return { ...state, flashes };
    }
  }
}

/** The thinking animation starts only after this long, so that quick answers do not flicker. */
const PONDER_AFTER = 450;
const FLASH_SPAN = 2600;
/** How long the stars of a completed quest stay in the middle of the room. */
const BURST_SPAN = 3200;
/** While the child types, the server hears of it at least this often. */
const TYPING_EVERY = 3000;
/** While everyone sleeps, the page asks this often whether the day has time again. */
const NIGHT_CHECK = 30_000;

/** What a reaction does to the character it concerns. */
const RESPONSES: Record<Emoji, { mood: Mood; gesture: Gesture | null }> = {
  '👍': { mood: 'happy', gesture: 'nod' },
  '❤️': { mood: 'happy', gesture: 'hop' },
  '😂': { mood: 'happy', gesture: 'giggle' },
  '😮': { mood: 'amazed', gesture: null },
  '😢': { mood: 'caring', gesture: 'nod' },
};

type Options = {
  /** The room cannot be used from here any more: the profile is gone, the device unpaired, or the child left. */
  onGone: () => void;
  /** A character should move: it waves, hops or nods. */
  onCue: (id: string, gesture: Gesture) => void;
  /** Something happened that can be heard. */
  onSound: (cue: Cue) => void;
};

/**
 * One device's view of a room. Opening the live channel enters the room; from then on the server
 * says what happens, one event at a time, and this hook turns the events into what is on stage.
 */
export function useRoom(childId: string, { onGone, onCue, onSound }: Options) {
  const [state, dispatch] = useReducer(reduce, INITIAL);
  /** Counts the times the channel was opened on purpose: taking the room back, waking everyone up. */
  const [attempt, setAttempt] = useState(0);
  const current = useRef(state);
  current.current = state;
  const handlers = useRef({ onGone, onCue, onSound });
  handlers.current = { onGone, onCue, onSound };
  const typed = useRef({ hasText: false, at: 0 });

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the request to open the channel again
  useEffect(() => {
    const timers = new Set<number>();
    const later = (task: () => void, ms: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        task();
      }, ms);
      timers.add(timer);
    };
    let gone = false;
    const leave = () => {
      if (gone) return;
      gone = true;
      handlers.current.onGone();
    };
    const flash = (id: string, emoji: Emoji) => {
      const { mood, gesture } = RESPONSES[emoji];
      dispatch({ type: 'flash', id, mood });
      later(() => dispatch({ type: 'flash', id, mood: null }), FLASH_SPAN);
      if (gesture) handlers.current.onCue(id, gesture);
    };
    /** Who has spoken since this device entered: everyone waves with their first line. */
    const greeted = new Set<string>();
    /**
     * Who is in the room, for what can be heard. Kept here and not read from the state, because
     * two events can arrive before the page has drawn the first.
     */
    let heard: { cast: Character[]; others: Character[]; level: ReadingLevel } | null = null;
    const who = (id: string) =>
      heard?.cast.find((character) => character.id === id) ??
      heard?.others.find((character) => character.id === id) ??
      null;

    const source = new EventSource(roomEventsPath(childId));
    source.onmessage = (incoming) => {
      const event = JSON.parse(incoming.data as string) as RoomEvent;
      // Without this the browser would reconnect by itself, take the room back or start a new session.
      if (event.type === 'taken-over' || event.type === 'closed' || event.type === 'night') {
        source.close();
        handlers.current.onSound({ kind: 'hush' });
      }
      if (event.type === 'closed' && event.reason === 'left') {
        leave();
        return;
      }
      if (event.type === 'ready') {
        greeted.clear();
        typed.current = { hasText: false, at: 0 };
        const { cast, characters, child } = event.snapshot;
        heard = { cast, others: characters, level: child.readingLevel };
      }
      if (event.type === 'stage' && heard) heard = { ...heard, cast: event.cast };
      if (event.type === 'phase') {
        if (event.phase === 'thinking') {
          later(() => dispatch({ type: 'ponder' }), PONDER_AFTER);
          handlers.current.onSound({ kind: 'thinking', cast: heard?.cast ?? [] });
        } else handlers.current.onSound({ kind: 'answered' });
      }
      if (event.type === 'message' && event.message.author === 'child') handlers.current.onSound({ kind: 'sent' });
      if (event.type === 'message' && event.message.author !== 'child') {
        const { id, author, text } = event.message;
        later(() => dispatch({ type: 'spoken', id }), event.revealMs);
        const first = !greeted.has(author);
        if (first) {
          greeted.add(author);
          handlers.current.onCue(author, 'wave');
        }
        const character = who(author);
        if (character && heard) {
          const { revealMs } = event;
          handlers.current.onSound({ kind: 'line', character, text, level: heard.level, revealMs, first });
        }
      }
      if (event.type === 'stars') {
        handlers.current.onSound({ kind: 'stars', earned: event.earned, cast: heard?.cast ?? [] });
        // Everyone in the room is glad about it.
        for (const { id } of current.current.snapshot?.cast ?? []) {
          dispatch({ type: 'flash', id, mood: 'happy' });
          later(() => dispatch({ type: 'flash', id, mood: null }), FLASH_SPAN);
          handlers.current.onCue(id, 'cheer');
          handlers.current.onCue(id, 'hop');
        }
        const id = (current.current.starBurst?.id ?? 0) + 1;
        later(() => dispatch({ type: 'burst-over', id }), BURST_SPAN);
      }
      if (event.type === 'reaction' && event.emoji) {
        // The child marked a character's line, or a character marked the child's.
        const target = current.current.messages.find((message) => message.id === event.messageId);
        const moved = event.by === 'child' ? target?.author : event.by;
        if (moved && moved !== 'child') flash(moved, event.emoji);
        handlers.current.onSound({
          kind: 'reaction',
          emoji: event.emoji,
          moved: moved && moved !== 'child' ? who(moved) : null,
        });
      }
      dispatch({ type: 'event', event });
    };
    source.onerror = () => {
      // Closed for good means the server refused: no such profile on this device any more.
      if (source.readyState === EventSource.CLOSED) leave();
      else dispatch({ type: 'reconnecting' });
    };
    return () => {
      gone = true;
      source.close();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [childId, attempt]);

  const { connection } = state;
  const night = state.status === 'night';

  /**
   * Nobody can wake the room at night, but the day may get time again: the parents add some, or
   * it is tomorrow. The page asks while it is looked at, and enters as soon as the room is awake.
   */
  useEffect(() => {
    if (!night) return;
    let stopped = false;
    const ask = () => {
      if (document.hidden) return;
      void api
        .room(childId)
        .then((snapshot) => {
          if (!stopped && !snapshot.asleep) setAttempt((count) => count + 1);
        })
        .catch(() => undefined);
    };
    const timer = window.setInterval(ask, NIGHT_CHECK);
    document.addEventListener('visibilitychange', ask);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', ask);
    };
  }, [childId, night]);

  /** There are no scenes among the characters while nobody can see the room. */
  useEffect(() => {
    if (!connection) return;
    const report = () =>
      void roomApi(childId, connection)
        .visible(!document.hidden)
        .catch(() => undefined);
    document.addEventListener('visibilitychange', report);
    return () => document.removeEventListener('visibilitychange', report);
  }, [childId, connection]);

  const say = useCallback(
    async (text: string, to: string | null, typing: TypingSums) => {
      if (!connection) throw new Failure('network');
      await roomApi(childId, connection).say(text, to, typing);
      typed.current = { hasText: false, at: 0 };
    },
    [childId, connection],
  );

  /** Tells the server that a key was pressed, so nobody talks over a child who is typing. */
  const typing = useCallback(
    (hasText: boolean) => {
      if (!connection) return;
      const now = Date.now();
      const last = typed.current;
      if (hasText === last.hasText && (!hasText || now - last.at < TYPING_EVERY)) return;
      typed.current = { hasText, at: now };
      void roomApi(childId, connection)
        .typing(hasText)
        .catch(() => undefined);
    },
    [childId, connection],
  );

  const react = useCallback(
    (messageId: string, emoji: Emoji | null) => {
      if (!connection) return;
      void roomApi(childId, connection)
        .react(messageId, emoji)
        .catch(() => undefined);
    },
    [childId, connection],
  );

  /**
   * The picture board opens or closes without a choice. While it is open nothing new appears in
   * the room behind it.
   */
  const board = useCallback(
    (open: boolean) => {
      if (open) dispatch({ type: 'board-seen' });
      if (!connection) return;
      void roomApi(childId, connection)
        .board(open)
        .catch(() => undefined);
    },
    [childId, connection],
  );

  /** The child confirmed place and cast on the picture board. The room answers with a "stage" event. */
  const move = useCallback(
    async (backdrop: string, cast: string[]) => {
      if (!connection) throw new Failure('network');
      await roomApi(childId, connection).move(backdrop, cast);
    },
    [childId, connection],
  );

  /** The star shop opens or closes. While it is open nothing new appears in the room behind it. */
  const shop = useCallback(
    (open: boolean) => {
      if (!connection) return;
      void roomApi(childId, connection)
        .shop(open)
        .catch(() => undefined);
    },
    [childId, connection],
  );

  /**
   * The child spends stars on a thing of the star shop or opens a place with them. The room answers
   * with a "shop" event, and for a place with a "stage" event before it.
   */
  const buy = useCallback(
    async (kind: 'thing' | 'place', id: string) => {
      if (!connection) throw new Failure('network');
      await roomApi(childId, connection).buy(kind, id);
    },
    [childId, connection],
  );

  /** Something the child owns goes into the room, onto a character, or away (by: null). */
  const use = useCallback(
    async (thing: string, by: string | null) => {
      if (!connection) throw new Failure('network');
      await roomApi(childId, connection).use(thing, by);
    },
    [childId, connection],
  );

  /** Through the door: this ends the session. The room answers with "closed", which leads home. */
  const leave = useCallback(async () => {
    if (connection)
      await roomApi(childId, connection)
        .leave()
        .catch(() => undefined);
    handlers.current.onGone();
  }, [childId, connection]);

  const reopen = useCallback(() => setAttempt((count) => count + 1), []);

  return { state, say, typing, react, board, move, shop, buy, use, leave, reopen };
}

export type RoomPhaseName = RoomPhase;
