import type { PageData } from './guide.ts';
import { BASE, href } from './links.ts';

type ContentsProps = {
  page: PageData;
  heading: string;
  /** The page holds the board twice while it is open as a dialog, so each has an id of its own. */
  id?: string;
};

/** The chapters as the picture board of the room: eight places, eight chapters. */
export function Contents({ page, heading, id = 'contents' }: ContentsProps) {
  return (
    <nav className="contents" id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="board-ask">
        {heading}
      </h2>
      <ul className="board-places">
        {page.chapters.map(({ slug, title, place }) => (
          <li key={slug}>
            <a
              className="board-place"
              href={href(page.language, slug)}
              aria-current={slug === page.slug ? 'page' : undefined}
            >
              <img
                className="room mini"
                src={`${BASE}pictures/places/${place}.webp`}
                width="800"
                height="450"
                alt=""
                loading="lazy"
              />
              <span className="board-place-name">{title}</span>
              {slug === page.slug && <span className="board-here">{page.texts.here}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
