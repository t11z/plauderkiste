import type { Board, Character, Language, PersonaId, Place } from '@plauderkiste/shared';
import type { InterfaceTexts } from '../text/en/interface.ts';
import type { Scene } from './chapters.ts';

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
  html: string;
};

export type Chapter = Scene & {
  title: string;
  /** What the page is about: the first paragraph of a chapter, and the description for search engines. */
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

/** What the search has to know about a language. */
export type SearchRules = {
  /** Words that say nothing about what somebody is looking for. */
  ignore: string;
  /** What is cut off a word, so that its forms become one. A regular expression. */
  endings: string;
  /** Words a visitor says hello with. */
  greetings: string;
};

/** The file the browser fetches when somebody begins to type. */
export type SearchFile = { rules: SearchRules; entries: Entry[] };

export type ChapterLink = { slug: string; title: string; place: string };

/** What the browser needs to bring a page to life. It is written into the page as JSON. */
export type PageData = {
  slug: string;
  language: Language;
  /** The languages of the guide, each by its own name. */
  languages: { language: Language; name: string }[];
  texts: InterfaceTexts;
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
