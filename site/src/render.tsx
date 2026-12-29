import { LANGUAGES, type Language, type PersonaId } from '@plauderkiste/shared';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { serverTexts } from '../../apps/server/src/texts/index.ts';
import { LANGUAGE_NAMES, translator } from '../../apps/web/src/i18n.tsx';
import { ChapterArticle, HomeArticle } from './articles.tsx';
import { CHAPTERS, HOME, type Scene } from './chapters.ts';
import { contentIn } from './content.ts';
import { Guide } from './Guide.tsx';
import type { Chapter, PageData, SearchFile } from './guide.ts';
import { LANGUAGE_KEY } from './Languages.tsx';
import { BASE, folderOf, href } from './links.ts';
import { escaped, markdownIn } from './markdown.tsx';
import { differences, interfaceIn, sourceOf } from './texts.ts';
import { widgetsIn } from './widgets.tsx';

/** Where the guide is published. Only search engines, link previews and the README need the full address. */
export const SITE = 'https://plauderkiste.tsprock.dev';

/** What a page loads. It differs between the build and the development server. */
export type Assets = { head: string; body: string };

/** A bubble holds this many characters. */
const BUBBLE = 140;

const lines = (texts: Record<string, string>, cast: readonly PersonaId[]) =>
  Object.entries(texts).flatMap(([by, text]) => (cast.includes(by) ? [{ by, text }] : []));

/** Everything the guide says in one language. */
function guideIn(language: Language) {
  const { texts, search } = interfaceIn(language);
  const content = contentIn(language);
  const t = translator(language);
  const widgets = widgetsIn(language, content, texts, t);
  const html = markdownIn({ language, t, widgets, quotes: { parentsNotice: serverTexts(language).parentsNotice } });

  const read = (scene: Scene): Chapter => {
    const { head, sections, file } = sourceOf(language, scene.slug);
    const { title = '', lead = '', ...said } = head;
    const spoken = lines(said, scene.cast);
    for (const text of [...spoken.map(({ text }) => text), ...sections.map(({ say }) => say)]) {
      if (text.length > BUBBLE) throw new Error(`${file}: "${text}" has ${text.length} characters, ${BUBBLE} fit.`);
    }
    return {
      ...scene,
      title,
      lead,
      lines: spoken,
      sections: sections.map(({ body, words, ...section }) => {
        const more = [...body.matchAll(/^\{(\w+)\}$/gm)].map(([, name = '']) => widgets[name]?.words ?? '');
        return { ...section, words: [words, ...more].join(' '), html: html(body) };
      }),
    };
  };

  const home = read(HOME);
  const chapters = CHAPTERS.map(read);
  const links = chapters.map(({ slug, title, place }) => ({ slug, title, place }));

  const dataOf = ({ slug, title, place, cast, lines }: Chapter): PageData => {
    // The page about the characters shows all of them, and its picture board can seat any.
    const everyone = slug === 'characters-and-places';
    const characters = everyone ? content.characters : cast.map(content.character);
    return {
      slug,
      language,
      languages: LANGUAGES.map((one) => ({ language: one, name: LANGUAGE_NAMES[one] })),
      texts,
      title,
      place: content.place(place),
      cast: cast.map(content.character),
      characters,
      lines,
      chatter: Object.fromEntries(characters.map(({ id }) => [id, content.linesOf(id)])),
      // On the first page the sign hangs over the ones in the middle.
      speakers: slug === '' ? cast.filter((_, index) => index === 0 || index === cast.length - 1) : cast,
      chapters: links,
      board: everyone ? { places: content.places, characters: content.characters, fresh: false } : null,
    };
  };

  return { t, search, home, chapters, dataOf };
}

/**
 * On the first page, before anything is shown: a visitor whose browser asks for another language goes
 * there, as the product does it. Whoever has chosen a language here gets that one.
 */
const FORWARD = `<script>
(() => {
  const written = ${JSON.stringify(LANGUAGES)};
  let chosen = null;
  try {
    chosen = localStorage.getItem('${LANGUAGE_KEY}');
  } catch {}
  const wanted = [chosen, ...navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase())];
  const language = wanted.find((one) => written.includes(one));
  if (language && language !== 'en') location.replace('${BASE}' + language + '/' + location.hash);
})();
</script>
`;

type Document = { chapter: Chapter; data: PageData; article: string; assets: Assets; t: ReturnType<typeof translator> };

function documentOf({ chapter, data, article, assets, t }: Document): string {
  const { slug, language } = data;
  const title = slug ? `${chapter.title} · Plauderkiste` : chapter.title;
  const address = `${SITE}${href(language, slug)}`;
  const alternates = [...LANGUAGES.map((one) => [one, one] as const), ['x-default', 'en'] as const].map(
    ([name, one]) => `<link rel="alternate" hreflang="${name}" href="${SITE}${href(one, slug)}">`,
  );
  // "<" is written as an escape, so that no text can end the script element.
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
${slug === '' && language === 'en' ? FORWARD : ''}<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaped(title)}</title>
<meta name="description" content="${escaped(chapter.lead)}">
<meta name="theme-color" content="#AEB8F2">
<link rel="canonical" href="${address}">
${alternates.join('\n')}
<link rel="icon" href="${BASE}favicon.ico" sizes="32x32">
<link rel="icon" href="${BASE}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${BASE}apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:title" content="${escaped(title)}">
<meta property="og:description" content="${escaped(chapter.lead)}">
<meta property="og:url" content="${address}">
<meta property="og:image" content="${SITE}${BASE}pictures/${folderOf(language)}preview.jpg">
<meta name="twitter:card" content="summary_large_image">
${assets.head}
<noscript><style>.needs-js{display:none!important}</style></noscript>
</head>
<body>
<div id="guide">${renderToString(<Guide page={data} article={article} t={t} />)}</div>
<script type="application/json" id="page-data">${json}</script>
${assets.body}
</body>
</html>
`;
}

const plain = (markup: string): string =>
  markup
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Every page of the guide and what its search box knows, by path. */
export function pages(assetsFor: (language: Language) => Assets): Map<string, string> {
  const wrong = LANGUAGES.flatMap((language) => [HOME, ...CHAPTERS].flatMap(({ slug }) => differences(language, slug)));
  if (wrong.length > 0) throw new Error(`Pages that differ from the English ones:\n${wrong.join('\n')}`);

  const all = new Map<string, string>();
  for (const language of LANGUAGES) {
    const { t, search, home, chapters, dataOf } = guideIn(language);
    const folder = folderOf(language);
    for (const chapter of [home, ...chapters]) {
      const data = dataOf(chapter);
      const Article = chapter === home ? HomeArticle : ChapterArticle;
      const article = renderToStaticMarkup(<Article page={data} chapter={chapter} />);
      const path = `${folder}${chapter.slug ? `${chapter.slug}/` : ''}index.html`;
      all.set(path, documentOf({ chapter, data, article, assets: assetsFor(language), t }));
    }
    const file: SearchFile = {
      rules: search,
      entries: chapters.flatMap(({ slug, title: chapter, sections }) =>
        sections.map(({ html, ...section }) => ({ slug, chapter, ...section, text: plain(html) })),
      ),
    };
    all.set(`${folder}search.json`, JSON.stringify(file));
  }
  return all;
}
