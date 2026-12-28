import type { Entry, SearchFile } from './guide.ts';

type Indexed = { entry: Entry; fields: Array<{ weight: number; words: Set<string> }> };

export type Search = {
  find: (question: string) => Entry[];
  /** Whether somebody only says hello. */
  greets: (question: string) => boolean;
};

/** Small letters without accents. The Turkish ı becomes an i, because many keyboards have no ı. */
const small = (text: string): string => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');

/** Finds the sections that fit a question. There is no language model behind it: it counts words. */
export function searcher({ rules, entries }: SearchFile): Search {
  const split = (text: string): string[] =>
    small(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 1);
  const ignored = new Set(split(rules.ignore));
  const endings = new RegExp(rules.endings, 'u');

  /** Cuts a word down to what its forms have in common. Crude, and good enough for a guide of this size. */
  const stem = (word: string): string =>
    word.length > 3
      ? word
          .replace(endings, '')
          .replace(/(.)\1$/u, '$1')
          .replace(/y$/, 'i')
      : word;
  const words = (text: string): string[] =>
    split(text)
      .filter((word) => !ignored.has(word))
      .map(stem);

  const index: Indexed[] = entries.map((entry) => ({
    entry,
    fields: [
      { weight: 6, words: new Set(words(entry.title)) },
      { weight: 5, words: new Set(words(entry.words)) },
      { weight: 3, words: new Set(words(entry.say)) },
      { weight: 2, words: new Set(words(entry.chapter)) },
      { weight: 1, words: new Set(words(entry.text)) },
    ],
  }));

  /** How well a section fits one word: the best field counts, and the beginning of a word counts half. */
  const fit = ({ fields }: Indexed, word: string): number => {
    let best = 0;
    for (const field of fields) {
      if (field.words.has(word)) best = Math.max(best, field.weight);
      else if (word.length > 3 && [...field.words].some((known) => known.startsWith(word))) {
        best = Math.max(best, field.weight / 2);
      }
    }
    return best;
  };

  const find = (question: string): Entry[] => {
    const asked = [...new Set(words(question))];
    const scores = index.map((section) => ({ entry: section.entry, score: 0 }));
    for (const word of asked) {
      const fits = index.map((section) => fit(section, word));
      const known = fits.filter((value) => value > 0).length;
      if (known === 0) continue;
      // A word that is everywhere says little, one that is in a single section says a lot.
      const rarity = Math.log(1 + index.length / known);
      fits.forEach((value, position) => {
        const score = scores[position];
        if (score) score.score += value * rarity;
      });
    }
    const best = Math.max(...scores.map(({ score }) => score));
    return scores
      .filter(({ score }) => score > 0 && score >= best * 0.45)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ entry }) => entry);
  };

  const greetings = new Set(split(rules.greetings));
  return { find, greets: (question) => split(question).some((word) => greetings.has(word)) };
}
