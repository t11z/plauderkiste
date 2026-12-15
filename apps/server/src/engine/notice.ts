import type { Language, Scene } from '@plauderkiste/shared';

/**
 * The one sentence every child reads on the first visit: the characters do not keep big worries to
 * themselves (specification sections 4.1 and 10.3). It is fixed text and not left to the model,
 * because a measurement run showed a model greeting without it. Short enough for reading level 1.
 * Play languages without a line of their own use the English one until their texts arrive.
 */
const PARENTS_NOTICE: Partial<Record<Language, string>> & { en: string } = {
  en: 'If we ever worry a lot about you, we tell your parents. Because we like you.',
  de: 'Bei großen Sorgen um dich sagen wir es deinen Eltern. Weil wir dich mögen.',
};

/** Said by a character that has not spoken in the greeting yet, so it does not sound like an afterthought. */
export function parentsNotice(
  greeting: Scene['bubbles'],
  castIds: readonly string[],
  language: Language,
): Scene['bubbles'][number] {
  const spoke = new Set(greeting.map((bubble) => bubble.speaker));
  const speaker = castIds.find((id) => !spoke.has(id)) ?? greeting.at(-1)?.speaker ?? castIds[0];
  if (speaker === undefined) throw new Error('A room needs characters.');
  return { speaker, text: PARENTS_NOTICE[language] ?? PARENTS_NOTICE.en, to: 'child' };
}
