import type { Language } from '@plauderkiste/shared';
import { de } from './de.ts';
import { en } from './en.ts';
import { fr } from './fr.ts';
import type { ServerTexts } from './types.ts';

export type { Line, Lines, ServerTexts } from './types.ts';

/** A play language without a file of its own borrows the English texts until its own arrive. */
const TEXTS: Partial<Record<Language, ServerTexts>> & { en: ServerTexts } = { en, de, fr };

export const serverTexts = (language: Language): ServerTexts => TEXTS[language] ?? TEXTS.en;

/** The play languages the server has texts of its own for. */
export const SERVER_TEXT_LANGUAGES = Object.keys(TEXTS) as Language[];
