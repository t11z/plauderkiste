import type { Character, Language, Place, QuestType } from '@plauderkiste/shared';

/**
 * What the guide says about characters, places, games and helplines comes from the same files the
 * product reads, so a number or a name here cannot differ from the one in the room. This module is
 * used while the pages are built and never reaches the browser.
 */
type Persona = {
  number: number;
  id: string;
  name: string;
  rig: string;
  voice: Character['voice'];
  texts: Record<Language, { displayName?: string; role: string; intro: string; examples: string[] }>;
};
type Backdrop = {
  number: number;
  id: string;
  home: string[];
  price: number;
  names: Record<Language, string>;
};
type Quest = {
  number: number;
  id: string;
  type: QuestType;
  texts: Record<Language, { name: string; offer: string; variants?: string[] }>;
};
type Helpline = { country: string; name: string; number: string; verified: string };

const personaFiles = import.meta.glob<Persona>('../../content/personas/*.json', { eager: true, import: 'default' });
const backdropFiles = import.meta.glob<Backdrop>('../../content/backdrops/*.json', { eager: true, import: 'default' });
const questFiles = import.meta.glob<Quest>('../../content/quests/*.json', { eager: true, import: 'default' });
const helplineFiles = import.meta.glob<Helpline>('../../content/helplines/*.json', { eager: true, import: 'default' });

const byNumber = <T extends { number: number }>(files: Record<string, T>): T[] =>
  Object.values(files).sort((a, b) => a.number - b.number);

const personas = byNumber(personaFiles);
const backdrops = byNumber(backdropFiles);
const quests = byNumber(questFiles);

function pick<T extends { id: string }>(list: readonly T[], id: string): T {
  const found = list.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`The guide names "${id}", and the content has nothing by that name.`);
  return found;
}

/** The content as a visitor reads it in one language. */
export function contentIn(language: Language) {
  const characters: Character[] = personas.map(({ id, name, rig, voice, texts }) => ({
    id,
    name: texts[language].displayName ?? name,
    role: texts[language].role,
    rig,
    voice,
  }));
  const places: Place[] = backdrops.map(({ id, names, price }) => ({
    id,
    name: names[language],
    art: id,
    price,
    open: price === 0,
  }));
  const character = (id: string): Character => pick(characters, id);
  const countryName = new Intl.DisplayNames([language], { type: 'region' });

  return {
    characters,
    places,
    character,
    place: (id: string): Place => pick(places, id),
    /** Who is at home in a place, by name. */
    hosts: (id: string): string[] => pick(backdrops, id).home.map((host) => character(host).name),
    /** Where a character is at home. The five of the first visit meet in the box room, which is nobody's home. */
    homeOf: (id: string): string | undefined => backdrops.find(({ home }) => home.includes(id))?.names[language],
    introOf: (id: string): string => pick(personas, id).texts[language].intro,
    /** Lines a character says when somebody taps it: the style samples of its card. */
    linesOf: (id: string): string[] => pick(personas, id).texts[language].examples,
    games: quests.map(({ id, type, texts }) => ({
      id,
      type,
      name: texts[language].name,
      // Some offers have a gap that is filled anew each time. The guide fills it with the first filling.
      offer: texts[language].offer
        .replace('{variant}', texts[language].variants?.[0] ?? '')
        .replace('{traveller}', character('flora').name),
    })),
    helplines: Object.values(helplineFiles)
      .map(({ country, name, number }) => ({ country: countryName.of(country) ?? country, name, number }))
      .sort((a, b) => a.country.localeCompare(b.country, language)),
  };
}

export type Content = ReturnType<typeof contentIn>;
