import type { Child, Language, Scene, SleepReason } from '@plauderkiste/shared';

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

/**
 * Said by the character that opened the greeting. A measurement run had a character say it that
 * had not introduced itself yet: the one serious sentence should come from someone the child has met.
 */
export function parentsNotice(
  greeting: Scene['bubbles'],
  castIds: readonly string[],
  language: Language,
): Scene['bubbles'][number] {
  const speaker = greeting[0]?.speaker ?? castIds[0];
  if (speaker === undefined) throw new Error('A room needs characters.');
  return { speaker, text: PARENTS_NOTICE[language] ?? PARENTS_NOTICE.en, to: 'child' };
}

/**
 * What a character says when the day's time is used up (section 4.6). Fixed text, because it is
 * the last word of the day and must not depend on a model that may be failing. It names no clock,
 * no limit and no parents: the characters are tired, and tomorrow they are back. It does not say
 * "good night" either, because the day's time may be used up at three in the afternoon. There is
 * more than one line, because a child that still writes is answered and then hears it again.
 */
const GOODNIGHT: Partial<Record<Language, readonly string[]>> & { en: readonly string[] } = {
  en: [
    'We are getting sleepy now, {child}. See you tomorrow!',
    'Now our eyes are closing, {child}. See you tomorrow!',
    'We are going to sleep now, {child}. Tomorrow we are back!',
  ],
  de: [
    'Wir werden jetzt müde, {child}. Bis morgen!',
    'Jetzt fallen uns die Augen zu, {child}. Bis morgen!',
    'Wir schlafen jetzt, {child}. Morgen sind wir wieder da!',
  ],
};

/**
 * The same last word when the budget of the period is used up (section 11.3). Nobody knows when
 * the characters are back, so these lines promise no tomorrow.
 */
const GOODBYE: Partial<Record<Language, readonly string[]>> & { en: readonly string[] } = {
  en: [
    'We are getting sleepy now, {child}. See you next time!',
    'Now our eyes are closing, {child}. See you next time!',
    'We are going to sleep now, {child}. Until next time!',
  ],
  de: [
    'Wir werden jetzt müde, {child}. Bis zum nächsten Mal!',
    'Jetzt fallen uns die Augen zu, {child}. Bis zum nächsten Mal!',
    'Wir schlafen jetzt, {child}. Bis zum nächsten Mal!',
  ],
};

/**
 * Said by the character that spoke last, so that it comes from the one the child was talking to.
 * count: how often it was said in this visit already.
 */
export function goodnight(
  castIds: readonly string[],
  lastSpeaker: string | null,
  child: Pick<Child, 'nickname' | 'language'>,
  count = 0,
  reason: SleepReason = 'day',
): Scene['bubbles'][number] {
  const speaker = castIds.find((id) => id === lastSpeaker) ?? castIds[0];
  const table = reason === 'budget' ? GOODBYE : GOODNIGHT;
  const lines = table[child.language] ?? table.en;
  const line = lines[count % lines.length];
  if (speaker === undefined || line === undefined) throw new Error('A room needs characters and a line.');
  return { speaker, text: line.replace('{child}', child.nickname), to: 'child' };
}
