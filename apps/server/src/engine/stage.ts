import { type Board, CAST_MAX, CAST_MIN, type Character, type Language, type Place } from '@plauderkiste/shared';
import { type Backdrop, type Content, characterOf, type Occasion, type Persona, placeOf } from '../content.ts';
import type { Db } from '../db.ts';
import * as rooms from '../room-store.ts';
import { boughtBackdrops } from './shop.ts';
import type { SceneEvent } from './types.ts';

/**
 * Place and cast of a room (specification sections 4.8, 6.1 and 6.3): who may be in it, who is,
 * who is the host, and which occasion of the place comes next. The rules are plain functions over
 * the shipped content, so they can be tested without a room.
 */

/** Everyone the child may seat, in the order of the picture board. */
export function allowedCharacters(content: Content, excluded: readonly string[]): Persona[] {
  return [...content.personas.values()].filter((persona) => !excluded.includes(persona.id));
}

/**
 * The cast that is really in the room. What was chosen loses everyone who is excluded or no longer
 * shipped. If fewer than three remain, the room fills up with allowed characters, first from the
 * starter cast and then in the order of Appendix B.
 */
export function resolveCast(content: Content, chosen: readonly string[] | null, excluded: readonly string[]): string[] {
  const allowed = (id: string) => content.personas.has(id) && !excluded.includes(id);
  const cast: string[] = [];
  for (const id of chosen ?? content.starterCast) {
    if (cast.length < CAST_MAX && allowed(id) && !cast.includes(id)) cast.push(id);
  }
  for (const id of [...content.starterCast, ...content.personas.keys()]) {
    if (cast.length >= CAST_MIN) break;
    if (allowed(id) && !cast.includes(id)) cast.push(id);
  }
  return cast;
}

/** A place is open to a child if it costs nothing or the child opened it with stars (section 8.4). */
export const isOpen = (backdrop: Backdrop, bought: ReadonlySet<string>): boolean =>
  backdrop.price === 0 || bought.has(backdrop.id);

/** The place a room plays in: the chosen one if it still exists and is open to the child, else the first one. */
export function resolveBackdrop(
  content: Content,
  chosen: string | null,
  bought: ReadonlySet<string> = new Set(),
): Backdrop {
  const backdrop = chosen === null ? undefined : content.backdrops.get(chosen);
  if (backdrop && isOpen(backdrop, bought)) return backdrop;
  const first = content.backdrops.get(content.starterBackdrop);
  if (!first) throw new Error('The content has no backdrop for the first visit.');
  return first;
}

/** Whether parents may exclude exactly these characters: all of them exist, and three stay allowed. */
export function exclusionsAllowed(content: Content, excluded: readonly string[]): boolean {
  if (new Set(excluded).size !== excluded.length) return false;
  if (!excluded.every((id) => content.personas.has(id))) return false;
  return content.personas.size - excluded.length >= CAST_MIN;
}

/** Whether a child may put exactly these characters into the room. */
export function castAllowed(content: Content, cast: readonly string[], excluded: readonly string[]): boolean {
  if (cast.length < CAST_MIN || cast.length > CAST_MAX) return false;
  if (new Set(cast).size !== cast.length) return false;
  return cast.every((id) => content.personas.has(id) && !excluded.includes(id));
}

/** The first character of the place's "at home" list that is in the room, or null: then anyone greets. */
export function hostOf(backdrop: Backdrop, castIds: readonly string[]): string | null {
  return backdrop.home.find((id) => castIds.includes(id)) ?? null;
}

/** Dusk by the clock of the household: from six in the evening to six in the morning. */
export function isAfterDusk(now: number): boolean {
  const hour = new Date(now).getHours();
  return hour >= 18 || hour < 6;
}

/**
 * Whether a scene comes with an occasion of the place (section 6.3): the greeting of a child that
 * returns, an arrival, and the first idle scene of a quiet stretch. Never an answer to the child,
 * and not the introduction of the very first visit, which has enough to say.
 */
export function occasionDue(event: SceneEvent): boolean {
  return (
    (event.type === 'session-start' && !event.firstVisit) ||
    event.type === 'arrived' ||
    (event.type === 'idle' && event.count === 1)
  );
}

/**
 * Draws one occasion of a place: among those that fit the time of day, one the child has never
 * met, and once all were met, the one met longest ago. random picks among equals.
 */
export function drawOccasion(
  backdrop: Backdrop,
  met: ReadonlyMap<string, number>,
  now: number,
  random: () => number,
): Occasion | null {
  const time = isAfterDusk(now) ? 'after-dusk' : 'day';
  const fitting = backdrop.occasions.filter((occasion) => occasion.when === undefined || occasion.when === time);
  if (fitting.length === 0) return null;
  const lastMet = (occasion: Occasion) => met.get(occasion.id) ?? Number.NEGATIVE_INFINITY;
  const oldest = Math.min(...fitting.map(lastMet));
  const candidates = fitting.filter((occasion) => lastMet(occasion) === oldest);
  return candidates[Math.min(Math.floor(random() * candidates.length), candidates.length - 1)] ?? null;
}

/** A room's place and cast as stored for a child, resolved against the shipped content. */
export type Stage = {
  backdrop: Backdrop;
  cast: Persona[];
  excluded: string[];
  /** The places the child opened with stars. */
  bought: ReadonlySet<string>;
  /** The child has opened the picture board at least once. */
  boardOpened: boolean;
  /** A character has pointed to the signpost already. */
  boardPointed: boolean;
};

export function loadStage(db: Db, content: Content, childId: string): Stage {
  const setup = rooms.getRoomSetup(db, childId);
  const excluded = setup.excluded.filter((id) => content.personas.has(id));
  const bought = boughtBackdrops(db, childId);
  return {
    backdrop: resolveBackdrop(content, setup.backdrop, bought),
    cast: resolveCast(content, setup.cast, excluded).flatMap((id) => content.personas.get(id) ?? []),
    excluded,
    bought,
    boardOpened: setup.boardOpenedAt !== null,
    boardPointed: setup.boardPointedAt !== null,
  };
}

/** What the child view needs to draw the room and the picture board. */
export function stageView(
  content: Content,
  stage: Stage,
  language: Language,
  signpost: boolean,
): { place: Place; cast: Character[]; characters: Character[]; board: Board | null } {
  return {
    place: placeOf(stage.backdrop, language, stage.bought.has(stage.backdrop.id)),
    cast: stage.cast.map((persona) => characterOf(persona, language)),
    characters: [...content.personas.values()].map((persona) => characterOf(persona, language)),
    board: signpost
      ? {
          places: [...content.backdrops.values()].map((backdrop) =>
            placeOf(backdrop, language, stage.bought.has(backdrop.id)),
          ),
          characters: allowedCharacters(content, stage.excluded).map((persona) => characterOf(persona, language)),
          fresh: !stage.boardOpened,
        }
      : null,
  };
}
