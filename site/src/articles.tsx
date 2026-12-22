import { fillText } from '@plauderkiste/shared';
import { Contents } from './Contents.tsx';
import type { Chapter, PageData, Section } from './guide.ts';
import { href } from './links.ts';
import { escaped } from './markdown.tsx';

/** A section with its title. The text is finished HTML, so the title goes in front of it as HTML, too. */
function Part({ section: { id, title, html }, anchor }: { section: Section; anchor: boolean }) {
  const heading = anchor ? `<a class="anchor" href="#${id}">${escaped(title)}</a>` : escaped(title);
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={anchor ? undefined : 'page'}
      dangerouslySetInnerHTML={{ __html: `<h2 id="${id}-title">${heading}</h2>${html}` }}
    />
  );
}

/** The first page: what this is, the chapters as a picture board, and what to know before a child uses it. */
export function HomeArticle({ page, chapter: { sections } }: { page: PageData; chapter: Chapter }) {
  const [first, ...others] = sections;
  return (
    <>
      {first && <Part section={first} anchor={false} />}
      <Contents page={page} heading={page.texts.where} />
      {others.map((section) => (
        <Part key={section.id} section={section} anchor={false} />
      ))}
    </>
  );
}

/** A chapter: title and overview on the first sheet, the sections, and the way on. */
export function ChapterArticle({ page, chapter }: { page: PageData; chapter: Chapter }) {
  const { language, texts, chapters } = page;
  const next = chapters[chapters.findIndex(({ slug }) => slug === chapter.slug) + 1];
  return (
    <>
      <article className="page">
        <header>
          <h1>{chapter.title}</h1>
          <p className="lead">{chapter.lead}</p>
          <ul className="overview" aria-label={texts.overview}>
            {chapter.sections.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`}>{title}</a>
              </li>
            ))}
          </ul>
        </header>
        {chapter.sections.map((section) => (
          <Part key={section.id} section={section} anchor />
        ))}
      </article>
      {next && (
        <a className="board-go onward" href={href(language, next.slug)} rel="next">
          <span>{fillText(texts.next, { title: next.title }, language)}</span>
        </a>
      )}
      <Contents page={page} heading={texts.whereNow} />
    </>
  );
}
