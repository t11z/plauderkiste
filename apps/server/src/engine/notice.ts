import type { Child, Language, Scene, SleepReason } from '@plauderkiste/shared';
import { serverTexts } from '../texts/index.ts';

/**
 * Said by the character that opened the scene, so also by the one that opened the greeting. A
 * measurement run had a character say it that had not introduced itself yet: the one serious
 * sentence should come from someone the child has met.
 */
export function parentsNotice(
  scene: Scene['bubbles'],
  castIds: readonly string[],
  language: Language,
): Scene['bubbles'][number] {
  const speaker = scene[0]?.speaker ?? castIds[0];
  if (speaker === undefined) throw new Error('A room needs characters.');
  return { speaker, text: serverTexts(language).parentsNotice, to: 'child' };
}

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
  const texts = serverTexts(child.language);
  const lines = reason === 'budget' ? texts.goodbye : texts.goodnight;
  const line = lines[count % lines.length];
  if (speaker === undefined || line === undefined) throw new Error('A room needs characters and a line.');
  return { speaker, text: line.replace('{child}', child.nickname), to: 'child' };
}
