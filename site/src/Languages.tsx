import type { Language } from '@plauderkiste/shared';
import type { MouseEvent } from 'react';
import type { PageData } from './guide.ts';
import { href } from './links.ts';

/** Where the language a visitor chose is kept. The first page reads it before anything is shown. */
export const LANGUAGE_KEY = 'plauderkiste.guide.language';

/** The same page in the other languages. */
export function Languages({ page }: { page: PageData }) {
  const choose = (event: MouseEvent<HTMLAnchorElement>, language: Language) => {
    // The sections have the same anchors in every language, so the visitor stays at the same one.
    event.currentTarget.hash = window.location.hash;
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // Not remembered then. The link still leads to the page.
    }
  };
  return (
    <ul className="language-list">
      {page.languages.map(({ language, name }) => (
        <li key={language}>
          <a
            href={href(language, page.slug)}
            lang={language}
            hrefLang={language}
            aria-current={language === page.language ? 'true' : undefined}
            onClick={(event) => choose(event, language)}
          >
            {name}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The languages behind a button, in the corner of the first page. It opens without JavaScript. */
export function Corner({ page }: { page: PageData }) {
  const { language, languages, texts } = page;
  return (
    <details className="corner">
      <summary aria-label={texts.language}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <g fill="none" stroke="#1E2452" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M2.5 12h19M12 2.5c5.5 5.5 5.5 13.5 0 19M12 2.5c-5.5 5.5-5.5 13.5 0 19" />
          </g>
        </svg>
        {languages.find((one) => one.language === language)?.name}
      </summary>
      <Languages page={page} />
    </details>
  );
}
