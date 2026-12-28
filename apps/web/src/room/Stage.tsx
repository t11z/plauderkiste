import { type Character, type Emoji, type ReadingLevel, type Shop, wordStarts } from '@plauderkiste/shared';
import { type CSSProperties, Fragment, type ReactNode, type SVGProps, useEffect, useMemo, useRef } from 'react';
import type { Translate } from '../i18n.tsx';
import { hasPlaceArt, PLACE_DEFS, placeArt, SIGNPOST } from './places.ts';
import { childReaction, ReactBar } from './reactions.tsx';
import type { Reader } from './readAloud.ts';
import { type BubbleBox, bubbleBox, castSpots, hasRig, type Rig, ROOM, rigOf, SHARED_DEFS } from './rigs.ts';
import { decorated, dressed, type Fitting } from './things.ts';
import type { Mood, RoomState, StageBubble } from './useRoom.ts';

type Look = 'child' | 'left' | 'right';
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';

export const timeOfDay = (hour: number): TimeOfDay =>
  hour >= 6 && hour < 10 ? 'morning' : hour >= 10 && hour < 17 ? 'day' : hour >= 17 && hour < 21 ? 'evening' : 'night';
/**
 * After dusk, by the same hours the server uses for the occasions of a place (Appendix E): the dome
 * of the observatory opens when the characters may speak of the stars, and not an hour before.
 */
export const afterDusk = (hour: number): boolean => hour >= 18 || hour < 6;

/** Custom properties for the stylesheet. React sets them through the style object, which the content security policy allows. */
const vars = (values: Record<`--${string}`, string>) => values as CSSProperties;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * One of the drawings. The markup is a file of this repository that the build puts into the bundle;
 * nothing a person typed, a model wrote or the network delivered ever gets here.
 */
function Art({ markup, ...rest }: { markup: string } & SVGProps<SVGGElement>) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: static artwork from the bundle, see above
  return <g {...rest} dangerouslySetInnerHTML={{ __html: markup }} />;
}

const MOUTHS = ['a', 'b', 'a', 'n', 'b', 'a', 'b', 'n'] as const;

/** What a character wears from the star shop, as the place in its drawing and the thing that goes there. */
function wornBy(shop: Shop | undefined, id: string): Fitting | null {
  const thing = shop?.things.find((candidate) => candidate.id === shop.worn[id]);
  return thing?.kind === 'accessory' ? { at: thing.slot, id: thing.id } : null;
}

/** Lets other parts of the room move a character for a moment by adding a class to its drawing. */
export type Figures = Map<string, SVGGElement>;

export function pulse(figures: Figures, id: string, name: string, ms: number): void {
  const figure = figures.get(id);
  if (!figure || calm()) return;
  figure.classList.add(name);
  window.setTimeout(() => figure.classList.remove(name), ms);
}

type FigureProps = {
  character: Character;
  rig: Rig;
  /** What the character has on, by the place in its drawing and the thing. */
  wornAt: string | null;
  wornId: string | null;
  mood: Mood;
  look: Look;
  talking: boolean;
  figures: Figures;
};

/**
 * A character on stage. Mood and gaze come from the room's state; everything short-lived (mouth
 * shapes while talking, blinking, the small habits) is done by hand on the element, so that
 * React and those effects never fight over the same attribute.
 */
function Figure({ character, rig, wornAt, wornId, mood, look, talking, figures }: FigureProps) {
  const ref = useRef<SVGGElement>(null);
  const markup = useMemo(
    () => (wornAt && wornId ? dressed(rig.markup, [{ at: wornAt, id: wornId }]) : rig.markup),
    [rig, wornAt, wornId],
  );

  useEffect(() => {
    const figure = ref.current;
    if (!figure) return;
    figures.set(character.id, figure);
    return () => {
      figures.delete(character.id);
    };
  }, [character.id, figures]);

  useEffect(() => {
    const figure = ref.current;
    if (!figure || !talking) return;
    figure.classList.add('is-talking');
    let step = 0;
    const timer = window.setInterval(() => {
      figure.dataset.mouth = MOUTHS[step % MOUTHS.length];
      step += 1;
    }, 130);
    return () => {
      window.clearInterval(timer);
      figure.classList.remove('is-talking');
      figure.dataset.mouth = 'n';
    };
  }, [talking]);

  useEffect(() => {
    const figure = ref.current;
    if (!figure || calm()) return;
    const timers = new Set<number>();
    const later = (task: () => void, ms: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        task();
      }, ms);
      timers.add(timer);
    };
    const show = (name: string, ms: number) => {
      figure.classList.add(name);
      later(() => figure.classList.remove(name), ms);
    };
    // Whoever sleeps keeps still: no blinking, no twitching, no habits.
    const awake = () => figure.dataset.mood !== 'asleep';
    const blink = () => {
      if (awake()) show('blink', 130);
      if (awake() && Math.random() < 0.18) later(() => show('blink', 120), 260);
      later(blink, between(2300, 5600));
    };
    const twitch = () => {
      if (awake()) show(Math.random() < 0.5 ? 'twitch' : 'twitch-r', 520);
      later(twitch, between(3800, 8200));
    };
    const habit = () => {
      if (awake() && !figure.classList.contains('is-talking')) show(rig.habit.name, rig.habit.ms);
      later(habit, between(18_000, 42_000));
    };
    later(blink, between(900, 3000));
    later(twitch, between(2600, 6000));
    later(habit, between(9000, 30_000));
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [rig]);

  return (
    <Art
      ref={ref}
      markup={markup}
      className="char"
      data-char={hasRig(character.rig) ? character.rig : 'pixel'}
      data-mood={mood}
      data-look={look}
      data-mouth="n"
    />
  );
}

/**
 * A percentage of the scene's height in units of the stage's width. The scene is always 16:9 and the
 * stage as wide as the scene, but in an upright window the stage is much higher.
 */
const sceneHeight = (percent: number) => `${((percent * ROOM.height) / ROOM.width).toFixed(3)}cqw`;

type BubbleProps = {
  bubble: StageBubble;
  box: BubbleBox;
  rig: Rig;
  character: Character;
  level: ReadingLevel;
  latest: boolean;
  /** Null where nothing can be read aloud. */
  reader: Reader | null;
  onReact: (emoji: Emoji | null) => void;
  t: Translate;
};

function Bubble({ bubble, box, rig, character, level, latest, reader, onReact, t }: BubbleProps) {
  const { message, revealMs } = bubble;
  // Every word gets its moment: the server says how long the whole line takes, the reading level how the time is shared.
  const words = useMemo(
    () =>
      wordStarts(message.text, level, revealMs).map(({ word, start }, index) => ({
        word,
        start: Math.round(start),
        key: `${index}`,
      })),
    [message.text, level, revealMs],
  );
  const mine = childReaction(message);
  const reading = reader?.reading === message.id;

  return (
    <div
      className={`bubble-slot${latest ? ' is-latest' : ''}`}
      style={vars({
        '--bx': `${box.left}%`,
        '--bw': `${box.width}%`,
        '--bb': sceneHeight(box.bottom),
        '--centre': `${box.centre}`,
      })}
    >
      <div
        className={`bubble${message.text.length > 110 ? ' long' : ''}`}
        style={vars({ '--speaker': rig.color, '--tail': `${box.tail}%` })}
      >
        <span className="bubble-name">{character.name}</span>
        {reader && (
          <button
            type="button"
            className="bubble-read"
            aria-label={t(reading ? 'room.readStop' : 'room.readAloud')}
            aria-pressed={reading}
            onClick={() => reader.toggle(message.id, message.text, character.voice)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              {reading ? (
                <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
              ) : (
                <>
                  <path d="M4 9.5h3.2L12 5.6v12.8L7.200 14.5H4z" fill="currentColor" />
                  <path
                    d="M15.200 9.200a4 4 0 0 1 0 5.600M17.800 6.600a7.600 7.600 0 0 1 0 10.800"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.900"
                    strokeLinecap="round"
                  />
                </>
              )}
            </svg>
          </button>
        )}
        <p className="bubble-text">
          {words.map(({ word, start, key }) => (
            <Fragment key={key}>
              <span className="w" style={{ animationDelay: `${start}ms` }}>
                {word}
              </span>{' '}
            </Fragment>
          ))}
        </p>
        {mine && (
          <span className="bubble-badge" aria-hidden="true">
            {mine}
          </span>
        )}
        <ReactBar className="bubble-reacts" current={mine} onReact={onReact} t={t} />
      </div>
    </div>
  );
}

type StageProps = {
  state: RoomState;
  /** The character the child is talking to, if one is picked. */
  picked: string | null;
  /** A key was pressed a moment ago: everyone listens. */
  typing: boolean;
  figures: Figures;
  onPick: (id: string) => void;
  onReact: (messageId: string, emoji: Emoji | null) => void;
  /** The child tapped the signpost. */
  onSignpost: () => void;
  /** Reads a bubble aloud. Null where that cannot be done. */
  reader: Reader | null;
  t: Translate;
  /** Whatever lies over the room: notes, notices, the history. */
  children?: ReactNode;
};

/**
 * The portraits of all characters as symbols, and the gradients every drawing shares. It takes no
 * room on the page, but has to be rendered once wherever a face or a place is shown. With a star
 * shop the portraits show what the characters wear.
 */
export function Sprite({ characters, shop }: { characters: readonly Character[]; shop?: Shop }) {
  return (
    <svg className="room-sprite" aria-hidden="true" focusable="false">
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static artwork from the bundle, as in Art */}
      <defs dangerouslySetInnerHTML={{ __html: `${SHARED_DEFS}\n${PLACE_DEFS}` }} />
      {characters.map((character) => {
        const rig = rigOf(character.rig);
        const worn = wornBy(shop, character.id);
        return (
          <symbol key={character.id} id={`face-${character.id}`} viewBox={rig.portrait}>
            <Art
              markup={worn ? dressed(rig.markup, [worn]) : rig.markup}
              className="char still"
              data-char={hasRig(character.rig) ? character.rig : 'pixel'}
              data-mood="neutral"
              data-look="child"
              data-mouth="n"
            />
          </symbol>
        );
      })}
    </svg>
  );
}

/** A place as a drawing without characters: the stage uses it, and the picture board shows it small. */
export function PlacePicture({ art, className }: { art: string; className: string }) {
  const place = placeArt(art);
  return (
    <svg
      className={className}
      data-place={hasPlaceArt(art) ? art : 'box-room'}
      viewBox={`0 0 ${ROOM.width} ${ROOM.height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <Art markup={place.back} />
      <Art markup={place.front} />
    </svg>
  );
}

/** The signpost, drawn on 134 by 318 units: two boards on a post, one for the place and one for the friends. */
function SignpostPicture() {
  return (
    <svg viewBox={`0 0 ${SIGNPOST.width} ${SIGNPOST.height}`} aria-hidden="true" focusable="false">
      <ellipse cx="104" cy="306" rx="30" ry="8" fill="#1E2452" opacity=".16" />
      <rect x="96" y="16" width="16" height="292" rx="6" fill="#8A5633" />
      <rect x="96" y="16" width="6" height="292" rx="3" fill="#A56B42" />
      <rect x="84" y="296" width="40" height="13" rx="5" fill="#8A5633" />
      <rect x="84" y="296" width="40" height="5" rx="2.500" fill="#A56B42" />
      <circle cx="104" cy="16" r="12" fill="#E0527B" />
      <circle cx="100" cy="12" r="4.500" fill="#F28BA8" />
      <g>
        <path d="M30,46 H124 V98 H30 L4,72 Z" fill="#F2B92E" />
        <path d="M30,40 H124 V92 H30 L4,66 Z" fill="#FFD24A" />
        <path d="M46,70 L66,52 L86,70 V82 H46 Z" fill="#FFF8EC" />
        <path d="M41,71 L66,48 L91,71 H84 L66,55 L48,71 Z" fill="#E0527B" />
        <rect x="60" y="68" width="12" height="14" rx="2" fill="#3A4390" />
        <circle cx="104" cy="66" r="3.600" fill="#8A5633" />
      </g>
      <g>
        <path d="M10,118 H108 L130,144 L108,170 H10 Z" fill="#E9DEC9" />
        <path d="M10,112 H108 L130,138 L108,164 H10 Z" fill="#FFF8EC" />
        <circle cx="30" cy="138" r="12" fill="#27BFB0" />
        <circle cx="58" cy="138" r="12" fill="#E0527B" />
        <circle cx="86" cy="138" r="12" fill="#8C9BF2" />
        <g fill="#1E2452">
          <circle cx="26" cy="136" r="1.900" />
          <circle cx="34" cy="136" r="1.900" />
          <circle cx="54" cy="136" r="1.900" />
          <circle cx="62" cy="136" r="1.900" />
          <circle cx="82" cy="136" r="1.900" />
          <circle cx="90" cy="136" r="1.900" />
        </g>
        <g fill="none" stroke="#1E2452" strokeWidth="1.800" strokeLinecap="round">
          <path d="M25.500,141.500 q4.500,4 9,0" />
          <path d="M53.500,141.500 q4.500,4 9,0" />
          <path d="M81.500,141.500 q4.500,4 9,0" />
        </g>
        <circle cx="104" cy="138" r="3.600" fill="#8A5633" />
      </g>
    </svg>
  );
}

/** A line that ends on an exclamation mark is said with a smile, one that trails off with a thoughtful face. */
function speakingMood(text: string): Mood {
  if (/!\s*$/.test(text)) return 'happy';
  if (/…\s*$/.test(text)) return 'thinking';
  return 'neutral';
}

export function Stage({
  state,
  picked,
  typing,
  figures,
  onPick,
  onReact,
  onSignpost,
  reader,
  t,
  children,
}: StageProps) {
  const { snapshot, bubbles, childBubble, speaking, pondering, phase, flashes, arrivals } = state;
  // Today's time is used up: everyone sleeps, and nothing in the room can be pressed (section 4.6).
  const night = state.status === 'night';
  const art = placeArt(snapshot?.place.art ?? '');
  const shop = snapshot?.shop;
  const stars = snapshot?.stars ?? 0;
  // What the child put out is there in every place: each has the same named spots (section 15.3).
  const back = useMemo(() => {
    const placed = (shop?.placed ?? []).flatMap((id): Fitting[] => {
      const thing = shop?.things.find((candidate) => candidate.id === id);
      return thing?.kind === 'decoration' ? [{ at: thing.spot, id }] : [];
    });
    return decorated(art.back, placed, stars);
  }, [art.back, shop, stars]);
  const cast = snapshot?.cast ?? [];
  const spots = useMemo(() => castSpots(cast.length), [cast.length]);
  const level = snapshot?.child.readingLevel ?? 2;
  const boxes = cast.map((character, index) => {
    const spot = spots[index];
    return spot ? bubbleBox(spot, rigOf(character.rig), wornBy(shop, character.id)?.at === 'top') : null;
  });
  /** Above everybody's head: on a small stage a bubble is as wide as the room and hangs there. */
  const heads = Math.max(0, ...boxes.map((box) => box?.bottom ?? 0));

  // While the director works, not everyone ponders at once: the one who was asked does, or two who take turns.
  const lastChild = childBubble?.message ?? null;
  const thinkers = useMemo(() => {
    if (cast.length === 0) return [];
    if (lastChild?.to && lastChild.to !== 'child' && cast.some((character) => character.id === lastChild.to)) {
      return [lastChild.to];
    }
    const turn = state.messages.length;
    return [cast[turn % cast.length]?.id, cast[(turn + 2) % cast.length]?.id];
  }, [cast, lastChild, state.messages.length]);

  const indexOf = (id: string) => cast.findIndex((character) => character.id === id);
  const toward = (from: number, to: number): Look => (to < from ? 'left' : to > from ? 'right' : 'child');

  const moodOf = (id: string): Mood => {
    if (night) return 'asleep';
    const flash = flashes[id];
    if (flash) return flash;
    if (speaking?.author === id) return speakingMood(speaking.text);
    if (phase === 'resting') return 'caring';
    if (pondering && thinkers.includes(id)) return 'thinking';
    return 'neutral';
  };

  const lookOf = (id: string, index: number): Look => {
    if (typing || !speaking) return 'child';
    if (speaking.author !== id) return toward(index, indexOf(speaking.author));
    const partner = speaking.to && speaking.to !== 'child' ? indexOf(speaking.to) : -1;
    return partner >= 0 ? toward(index, partner) : 'child';
  };

  // Those standing a step further forward are drawn last, so they overlap their neighbours and not the other way round.
  const order = cast.map((_, index) => index).sort((a, b) => (spots[a]?.y ?? 0) - (spots[b]?.y ?? 0));

  return (
    <div
      className={`stage${typing ? ' child-typing' : ''}${night ? ' night' : ''}`}
      data-phase={phase}
      style={vars({ '--heads': sceneHeight(heads) })}
    >
      <Sprite characters={snapshot?.characters ?? []} shop={shop} />

      <div className="scene">
        <svg
          className="room"
          viewBox={`0 0 ${ROOM.width} ${ROOM.height}`}
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <Art key={`back-${snapshot?.place.id}`} markup={back} />
          {/* A new key lets everyone walk in again after the child changed place or cast. */}
          <g key={arrivals} className={arrivals > 0 ? 'cast arriving' : 'cast'}>
            {order.map((index) => {
              const character = cast[index];
              const spot = spots[index];
              if (!character || !spot) return null;
              const rig = rigOf(character.rig);
              const worn = wornBy(shop, character.id);
              return (
                <g
                  key={character.id}
                  className="spot"
                  data-picked={picked === character.id}
                  transform={`translate(${spot.x} ${spot.y}) scale(${spot.scale})`}
                >
                  <ellipse className="pick-ring" cx="0" cy="-6" rx={rig.reach + 34} ry="36" />
                  <g className="walk-in" style={{ animationDelay: `${index * 110}ms` }}>
                    <Figure
                      character={character}
                      rig={rig}
                      wornAt={worn?.at ?? null}
                      wornId={worn?.id ?? null}
                      mood={moodOf(character.id)}
                      look={lookOf(character.id, index)}
                      talking={speaking?.author === character.id}
                      figures={figures}
                    />
                  </g>
                  {night && (
                    <g className="zzz" transform={`translate(${Math.round(rig.reach * 0.5)} ${-rig.face - 70})`}>
                      <text className="z" x="0" y="0">
                        z
                      </text>
                      <text className="z" x="34" y="-44">
                        z
                      </text>
                      <text className="z" x="76" y="-96">
                        Z
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
          <Art key={`front-${snapshot?.place.id}`} markup={art.front} />
        </svg>

        {!night && snapshot?.board && (
          <button
            type="button"
            className={`signpost${snapshot.board.fresh ? ' is-fresh' : ''}`}
            aria-label={t('board.open')}
            aria-haspopup="dialog"
            style={{
              left: `${(SIGNPOST.x / ROOM.width) * 100}%`,
              top: `${(SIGNPOST.y / ROOM.height) * 100}%`,
              width: `${(SIGNPOST.width / ROOM.width) * 100}%`,
              height: `${(SIGNPOST.height / ROOM.height) * 100}%`,
            }}
            onClick={onSignpost}
          >
            <SignpostPicture />
          </button>
        )}

        {cast.map((character, index) => {
          const spot = spots[index];
          if (!spot || night) return null;
          const rig = rigOf(character.rig);
          const width = 2 * rig.reach * spot.scale;
          const height = rig.top * spot.scale + 12;
          return (
            <button
              key={character.id}
              type="button"
              className="spot-button"
              aria-pressed={picked === character.id}
              aria-label={t('room.pick', { name: character.name, role: character.role })}
              style={{
                left: `${((spot.x - width / 2) / ROOM.width) * 100}%`,
                width: `${(width / ROOM.width) * 100}%`,
                top: `${((spot.y - rig.top * spot.scale) / ROOM.height) * 100}%`,
                height: `${(height / ROOM.height) * 100}%`,
              }}
              onClick={() => onPick(character.id)}
            />
          );
        })}
      </div>
      {night && <div className="night-shade" />}

      {bubbles.map((bubble, position) => {
        const index = indexOf(bubble.message.author);
        const character = cast[index];
        const box = boxes[index];
        if (!character || !box) return null;
        return (
          <Bubble
            key={bubble.message.id}
            bubble={bubble}
            box={box}
            rig={rigOf(character.rig)}
            character={character}
            level={level}
            latest={position === bubbles.length - 1}
            reader={reader}
            onReact={(emoji) => onReact(bubble.message.id, emoji)}
            t={t}
          />
        );
      })}

      {childBubble && (
        <div key={childBubble.message.id} className={`child-bubble${childBubble.leaving ? ' leave' : ''}`}>
          <p>{childBubble.message.text}</p>
          {childBubble.message.reactions.length > 0 && (
            <span className="bubble-badge">{childBubble.message.reactions.map((reaction) => reaction.emoji)}</span>
          )}
        </div>
      )}

      {children}
    </div>
  );
}
