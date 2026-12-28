import type { Language } from '@plauderkiste/shared';
import { de } from './de.ts';
import { en, type TextKey } from './en.ts';
import { es } from './es.ts';
import { fr } from './fr.ts';
import { it } from './it.ts';
import { pt } from './pt.ts';
import { ru } from './ru.ts';
import { tr } from './tr.ts';

export type { TextKey };

/** The interface texts, one file per play language. */
export const TEXTS: Record<Language, Record<TextKey, string>> = { de, en, fr, es, pt, ru, tr, it };
