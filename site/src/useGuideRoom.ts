import {
  type Board,
  type Character,
  type Emoji,
  type PersonaId,
  type Place,
  type ReadingLevel,
  type RoomMessage,
  type RoomSnapshot,
  readingPause,
  revealDuration,
} from '@plauderkiste/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { boxesCollide, bubbleBox, castSpots, rigOf } from '../../apps/web/src/room/rigs.ts';
import { type Figures, pulse } from '../../apps/web/src/room/Stage.tsx';
import type { RoomSound } from '../../apps/web/src/room/sound.ts';
import type { Mood, RoomState, StageBubble } from '../../apps/web/src/room/useRoom.ts';
import type { Line, PageData } from './guide.ts';

/** Grown-ups read along at the pace of a fluent child. */
const LEVEL: ReadingLevel = 3;

/** How long everyone thinks before an answer comes. The answer is there at once. This is for the eye. */
const THINKING = 900;

/** Enough to open one place for stars on the picture board of the guide. */
const DEMO_STARS = 60;

/** What a reaction does to the character whose line was marked, as in the room. */
const RESPONSES: Record<Emoji, { mood: Mood; gesture: string | null; ms: number }> = {
  '👍': { mood: 'happy', gesture: 'nod', ms: 520 },
  '❤️': { mood: 'happy', gesture: 'hop', ms: 950 },
  '😂': { mood: 'happy', gesture: 'giggle', ms: 900 },
  '😮': { mood: 'amazed', gesture: null, ms: 0 },
  '😢': { mood: 'caring', gesture: 'nod', ms: 520 },
};

const message = (id: string, author: string, text: string): RoomMessage => ({
  id,
  at: 0,
  author,
  text,
  to: author === 'child' ? null : 'child',
  reactions: [],
});

const bubble = (id: string, { by, text }: Line): StageBubble => ({
  message: message(id, by, text),
  revealMs: revealDuration(text, LEVEL),
});

/** The room as it stands when a page opens: the first line is being said. */
function opening(page: PageData): RoomState {
  const snapshot: RoomSnapshot = {
    child: {
      id: 'visitor',
      nickname: '',
      avatar: 'star',
      address: 'neutral',
      language: page.language,
      readingLevel: LEVEL,
    },
    language: page.language,
    place: page.place,
    cast: page.cast,
    characters: page.characters,
    // The signpost stands wherever there is a board. In the guide it leads to the contents.
    board: page.board ?? { places: [], characters: [], fresh: false },
    history: [],
    phase: 'playing',
    helpline: null,
    stars: page.board ? DEMO_STARS : 0,
    shop: { things: [], owned: [], placed: [], worn: {} },
    readAloud: false,
    asleep: null,
  };
  const [first] = page.lines;
  const bubbles = first ? [bubble('line-0', first)] : [];
  return {
    status: 'live',
    connection: null,
    snapshot,
    messages: [],
    phase: 'playing',
    bubbles,
    childBubble: null,
    speaking: bubbles[0]?.message ?? null,
    pondering: false,
    flashes: {},
    arrivals: 0,
    starBurst: null,
  };
}

/** Two characters standing close cannot both keep a bubble. */
function collide(cast: readonly Character[], older: PersonaId, newer: PersonaId): boolean {
  const spots = castSpots(cast.length);
  const [a, b] = [older, newer].map((id) => {
    const index = cast.findIndex((candidate) => candidate.id === id);
    const spot = spots[index];
    const character = cast[index];
    return spot && character ? bubbleBox(spot, rigOf(character.rig)) : null;
  });
  return !a || !b || boxesCollide(a, b);
}

/**
 * The room of the guide. It looks and moves like the one of the product because it is drawn by the
 * same components. What happens in it is decided here: there is no server and no language model.
 */
export function useGuideRoom(page: PageData, figures: Figures, sound: { current: RoomSound | null }) {
  const [state, setState] = useState<RoomState>(() => opening(page));
  const timers = useRef(new Set<number>());
  const count = useRef(1);
  const latest = useRef(state);
  latest.current = state;

  const later = useCallback((task: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      task();
    }, ms);
    timers.current.add(timer);
  }, []);
  const settle = useCallback(() => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current.clear();
  }, []);

  /** Somebody says something. Returns how long that takes, the time to finish reading included. */
  const say = useCallback(
    (line: Line): number => {
      const spoken = bubble(`line-${count.current++}`, line);
      setState((current) => {
        const cast = current.snapshot?.cast ?? [];
        const previous = current.bubbles.at(-1);
        const keep = previous && !collide(cast, previous.message.author, line.by) ? [previous] : [];
        return {
          ...current,
          phase: 'playing',
          pondering: false,
          bubbles: [...keep, spoken],
          speaking: spoken.message,
          childBubble: current.childBubble && { ...current.childBubble, leaving: true },
        };
      });
      const character = latest.current.snapshot?.characters.find((candidate) => candidate.id === line.by);
      if (character) {
        const { text } = line;
        sound.current?.cue({ kind: 'line', character, text, level: LEVEL, revealMs: spoken.revealMs, first: false });
      }
      later(() => setState((current) => ({ ...current, phase: 'waiting', speaking: null })), spoken.revealMs);
      return spoken.revealMs + readingPause(line.text, LEVEL);
    },
    [later, sound],
  );

  // The first line is on the page already. The others follow it, each when the one before has been read.
  useEffect(() => {
    const [first, ...others] = page.lines;
    if (!first) return;
    const reveal = revealDuration(first.text, LEVEL);
    later(() => setState((current) => ({ ...current, phase: 'waiting', speaking: null })), reveal);
    let at = reveal + readingPause(first.text, LEVEL);
    for (const line of others) {
      later(() => say(line), at);
      at += revealDuration(line.text, LEVEL) + readingPause(line.text, LEVEL);
    }
    return settle;
  }, [page, later, say, settle]);

  /** The visitor asks something: it stands in the room, everyone thinks, and one of them answers. */
  const ask = useCallback(
    (question: string, answer: Promise<Line>) => {
      settle();
      sound.current?.cue({ kind: 'sent' });
      setState((current) => ({
        ...current,
        phase: 'thinking',
        pondering: true,
        speaking: null,
        bubbles: [],
        childBubble: { message: message(`asked-${count.current++}`, 'child', question), leaving: false },
      }));
      const asked = Date.now();
      void answer.then((line) => later(() => say(line), Math.max(0, THINKING - (Date.now() - asked))));
    },
    [later, say, settle, sound],
  );

  /** A tap on a character: it hops and says something. */
  const tap = useCallback(
    (line: Line) => {
      settle();
      pulse(figures, line.by, 'hop', 950);
      say(line);
    },
    [figures, say, settle],
  );

  const react = useCallback(
    (id: string, emoji: Emoji | null) => {
      const author = latest.current.bubbles.find((candidate) => candidate.message.id === id)?.message.author;
      if (!author) return;
      const response = emoji && RESPONSES[emoji];
      setState((current) => ({
        ...current,
        bubbles: current.bubbles.map((candidate) =>
          candidate.message.id === id
            ? { ...candidate, message: { ...candidate.message, reactions: emoji ? [{ by: 'child', emoji }] : [] } }
            : candidate,
        ),
        flashes: response ? { ...current.flashes, [author]: response.mood } : current.flashes,
      }));
      if (!emoji || !response) return;
      if (response.gesture) pulse(figures, author, response.gesture, response.ms);
      const moved = latest.current.snapshot?.cast.find((candidate) => candidate.id === author) ?? null;
      sound.current?.cue({ kind: 'reaction', emoji, moved });
      later(() => setState((current) => ({ ...current, flashes: {} })), 2600);
    },
    [figures, later, sound],
  );

  /** Everyone goes somewhere else, chosen on the picture board. */
  const move = useCallback(
    (place: Place, cast: Character[], line: Line) => {
      settle();
      setState((current) => ({
        ...current,
        snapshot: current.snapshot && { ...current.snapshot, place, cast },
        arrivals: current.arrivals + 1,
        bubbles: [],
        speaking: null,
        phase: 'waiting',
      }));
      later(() => say(line), 700);
    },
    [later, say, settle],
  );

  /** A place is opened with the stars of the guide. */
  const open = useCallback((id: string) => {
    setState((current) => {
      const { snapshot } = current;
      const place = snapshot?.board?.places.find((candidate) => candidate.id === id);
      if (!snapshot?.board || !place) return current;
      const places = snapshot.board.places.map((candidate) =>
        candidate.id === id ? { ...candidate, open: true } : candidate,
      );
      const board: Board = { ...snapshot.board, places };
      return { ...current, snapshot: { ...snapshot, board, stars: snapshot.stars - place.price } };
    });
  }, []);

  return { state, ask, tap, react, move, open };
}
