import type { Language } from '@plauderkiste/shared';
import { de } from './de.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { fr } from './fr.ts';
import { it } from './it.ts';
import { pt } from './pt.ts';
import { ru } from './ru.ts';
import { tr } from './tr.ts';
import type { ServerTexts } from './types.ts';

export type { Line, Lines, ServerTexts } from './types.ts';

const TEXTS: Record<Language, ServerTexts> = { de, en, fr, es, pt, ru, tr, it };

export const serverTexts = (language: Language): ServerTexts => TEXTS[language];
