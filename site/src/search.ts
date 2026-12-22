import type { Entry } from './guide.ts';

/** Words that say nothing about what somebody is looking for. */
const EMPTY = new Set(
  `a about am an and any are as at be been being but by can could did do does for from get go has have how i if in is it its
  just like long made many may me mean much my no not of on one or our should so some than that the their them then there these they this
  to too us use was we what when where which who why will with work works would you your
  child children kid kids son daughter plauderkiste`.split(/\s+/),
);

/** Cuts a word down to what its forms have in common. Crude, and good enough for a guide of this size. */
const stem = (word: string): string =>
  word.length > 3
    ? word
        .replace(/(es|s|ing|ed|er|ly|e)$/, '')
        .replace(/(.)\1$/, '$1')
        .replace(/y$/, 'i')
    : word;

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !EMPTY.has(word))
    .map(stem);

type Indexed = { entry: Entry; fields: Array<{ weight: number; words: Set<string> }> };

/** Finds the sections that fit a question. There is no language model behind it: it counts words. */
export function searcher(entries: readonly Entry[]): (question: string) => Entry[] {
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

  return (question) => {
    const asked = [...new Set(words(question))];
    const scores = index.map((section) => ({ entry: section.entry, score: 0, hits: 0 }));
    for (const word of asked) {
      const fits = index.map((section) => fit(section, word));
      const known = fits.filter((value) => value > 0).length;
      if (known === 0) continue;
      // A word that is everywhere says little, one that is in a single section says a lot.
      const rarity = Math.log(1 + index.length / known);
      fits.forEach((value, position) => {
        const score = scores[position];
        if (!score || value === 0) return;
        score.score += value * rarity;
        score.hits += 1;
      });
    }
    const best = Math.max(...scores.map(({ score }) => score));
    return scores
      .filter(({ score }) => score > 0 && score >= best * 0.45)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ entry }) => entry);
  };
}
