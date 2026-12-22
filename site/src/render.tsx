import type { PersonaId } from '@plauderkiste/shared';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { ChapterArticle } from './ChapterArticle.tsx';
import { CHARACTERS, character, linesOf, PLACES, place } from './content.ts';
import { Guide } from './Guide.tsx';
import type { Entry, PageData } from './guide.ts';
import { BASE } from './links.tsx';
import { HOME, HomeArticle } from './pages/home.tsx';
import { CHAPTERS } from './pages/index.ts';

/** Where the guide is published. Only search engines and link previews need the full address. */
const SITE = 'https://t11z.github.io';

/** What a page loads. It differs between the build and the development server. */
export type Assets = { head: string; body: string };

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

type Document = { title: string; description: string; data: PageData; article: string; assets: Assets };

function documentOf({ title, description, data, article, assets }: Document): string {
  const address = `${SITE}${BASE}${data.slug ? `${data.slug}/` : ''}`;
  // "<" is written as an escape, so that no text can end the script element.
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaped(title)}</title>
<meta name="description" content="${escaped(description)}">
<meta name="theme-color" content="#AEB8F2">
<link rel="canonical" href="${address}">
<link rel="icon" href="${BASE}favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:title" content="${escaped(title)}">
<meta property="og:description" content="${escaped(description)}">
<meta property="og:url" content="${address}">
<meta property="og:image" content="${SITE}${BASE}pictures/preview.jpg">
<meta name="twitter:card" content="summary_large_image">
${assets.head}
<noscript><style>.needs-js{display:none!important}</style></noscript>
</head>
<body>
<div id="guide">${renderToString(<Guide page={data} article={article} />)}</div>
<script type="application/json" id="page-data">${json}</script>
${assets.body}
</body>
</html>
`;
}

const links = CHAPTERS.map(({ slug, title, place }) => ({ slug, title, place }));

function pageData(
  slug: string,
  title: string,
  { place: where, cast, lines }: { place: string; cast: PersonaId[]; lines: PageData['lines'] },
): PageData {
  // The page about the characters shows all of them, and its picture board can seat any.
  const everyone = slug === 'characters-and-places';
  const characters = everyone ? CHARACTERS : cast.map(character);
  return {
    slug,
    title,
    place: place(where),
    cast: cast.map(character),
    characters,
    lines,
    chatter: Object.fromEntries(characters.map(({ id }) => [id, linesOf(id)])),
    // On the first page the sign hangs over the ones in the middle.
    speakers: slug === '' ? cast.filter((_, index) => index === 0 || index === cast.length - 1) : cast,
    chapters: links,
    board: everyone ? { places: PLACES, characters: CHARACTERS, fresh: false } : null,
  };
}

/** Every page of the guide by its path. */
export function pages(assets: Assets): Map<string, string> {
  const all = new Map<string, string>();
  all.set(
    'index.html',
    documentOf({
      title: HOME.title,
      description: HOME.description,
      data: pageData('', HOME.title, HOME),
      article: renderToStaticMarkup(<HomeArticle />),
      assets,
    }),
  );
  for (const chapter of CHAPTERS) {
    all.set(
      `${chapter.slug}/index.html`,
      documentOf({
        title: `${chapter.title} · Plauderkiste`,
        description: chapter.lead,
        data: pageData(chapter.slug, chapter.title, chapter),
        article: renderToStaticMarkup(<ChapterArticle chapter={chapter} />),
        assets,
      }),
    );
  }
  return all;
}

const plain = (markup: string): string =>
  markup
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Every section as the search box knows it. */
export function searchIndex(): Entry[] {
  return CHAPTERS.flatMap((chapter) =>
    chapter.sections.map(({ id, title, say, words, body }) => {
      if (say.length > 140) throw new Error(`"${say}" does not fit into a speech bubble (140 characters).`);
      const text = plain(renderToStaticMarkup(body));
      return { slug: chapter.slug, id, chapter: chapter.title, title, say, words, text };
    }),
  );
}
