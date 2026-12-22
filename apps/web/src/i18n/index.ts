import type { Language } from '@plauderkiste/shared';
import { de } from './de.ts';
import { en, type TextKey } from './en.ts';
import { fr } from './fr.ts';

export type { TextKey };

/**
 * The interface texts, one file per language. A language that is not listed here can be played in,
 * but the interface does not speak it yet.
 */
export const TEXTS = { en, de, fr } as const satisfies Partial<Record<Language, Record<TextKey, string>>>;
