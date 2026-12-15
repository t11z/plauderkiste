import type { Language } from '@plauderkiste/shared';

/** The play languages by the names the prompts use for them. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  de: 'German',
  en: 'English',
  fr: 'French',
  es: 'Spanish',
  pt: 'Portuguese',
  ru: 'Russian',
  tr: 'Turkish',
  it: 'Italian',
};

/**
 * Text that goes into a prompt as data: what the child wrote, and what a model wrote into memory.
 * Angle brackets are replaced so they cannot imitate the tags around the data.
 */
export function asData(text: string): string {
  return text.replace(/</g, '‹').replace(/>/g, '›').replace(/\s+/g, ' ').trim();
}
