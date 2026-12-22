import type { Board, Character, PersonaId, Place } from '@plauderkiste/shared';
import type { ReactNode } from 'react';

/** Something a character says in the room above a page. */
export type Line = { by: PersonaId; text: string };

export type Section = {
  /** The anchor. It is part of links from outside, so it does not change with the title. */
  id: string;
  title: string;
  /** What a character answers when somebody asks for this. A bubble holds 140 characters. */
  say: string;
  /** Words people ask with that neither title nor text contain. */
  words: string;
  body: ReactNode;
};

export type Chapter = {
  slug: string;
  title: string;
  /** Where the chapter plays, and who is there. */
  place: string;
  cast: PersonaId[];
  /** What the chapter is about: the first paragraph, and the description for search engines. */
  lead: string;
  lines: Line[];
  sections: Section[];
};

/** A section as the search knows it. */
export type Entry = {
  slug: string;
  id: string;
  chapter: string;
  title: string;
  say: string;
  words: string;
  text: string;
};

export type ChapterLink = { slug: string; title: string; place: string };

/** What the browser needs to bring a page to life. It is written into the page as JSON. */
export type PageData = {
  slug: string;
  title: string;
  place: Place;
  cast: Character[];
  /** Everyone whose face the page shows. */
  characters: Character[];
  lines: Line[];
  /** What each character says when it is tapped. */
  chatter: Record<PersonaId, string[]>;
  /** Who answers a question. In the first room the sign hangs in the middle, so the answers come from the sides. */
  speakers: PersonaId[];
  chapters: ChapterLink[];
  /** The picture board of the room, on the page that explains it. */
  board: Board | null;
};
