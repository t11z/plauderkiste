import type { Language } from '@plauderkiste/shared';

export const BASE = import.meta.env.BASE_URL;
export const REPO = 'https://github.com/t11z/plauderkiste';

/** English is at the root of the site, every other language in a folder of its own. */
export const folderOf = (language: Language): string => (language === 'en' ? '' : `${language}/`);

/** The address of a page. Its name and the anchors on it are the same in every language. */
export const href = (language: Language, slug: string, id?: string): string =>
  `${BASE}${folderOf(language)}${slug ? `${slug}/` : ''}${id ? `#${id}` : ''}`;
