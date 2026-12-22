import { Contents } from './Contents.tsx';
import type { Chapter } from './guide.ts';
import { href } from './links.tsx';
import { CHAPTERS } from './pages/index.ts';

/** A chapter: title and overview on the first sheet, the sections, and the way on. */
export function ChapterArticle({ chapter }: { chapter: Chapter }) {
  const next = CHAPTERS[CHAPTERS.indexOf(chapter) + 1];
  return (
    <>
      <article className="page">
        <header>
          <h1>{chapter.title}</h1>
          <p className="lead">{chapter.lead}</p>
          <ul className="overview" aria-label="In this chapter">
            {chapter.sections.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`}>{title}</a>
              </li>
            ))}
          </ul>
        </header>
        {chapter.sections.map(({ id, title, body }) => (
          <section key={id} id={id} aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`}>
              <a className="anchor" href={`#${id}`}>
                {title}
              </a>
            </h2>
            {body}
          </section>
        ))}
      </article>
      {next && (
        <a className="board-go onward" href={href(next.slug)} rel="next">
          <span>Next: {next.title}</span>
        </a>
      )}
      <Contents
        chapters={CHAPTERS.map(({ slug, title, place }) => ({ slug, title, place }))}
        heading="Where do we go now?"
        here={chapter.slug}
      />
    </>
  );
}
