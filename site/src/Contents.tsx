import type { ChapterLink } from './guide.ts';
import { BASE, href } from './links.tsx';

type ContentsProps = {
  chapters: readonly ChapterLink[];
  heading: string;
  /** The page holds the board twice while it is open as a dialog, so each has an id of its own. */
  id?: string;
  /** The chapter the visitor is in. */
  here?: string;
};

/** The chapters as the picture board of the room: eight places, eight chapters. */
export function Contents({ chapters, heading, id = 'contents', here }: ContentsProps) {
  return (
    <nav className="contents" id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="board-ask">
        {heading}
      </h2>
      <ul className="board-places">
        {chapters.map(({ slug, title, place }) => (
          <li key={slug}>
            <a className="board-place" href={href(slug)} aria-current={slug === here ? 'page' : undefined}>
              <img
                className="room mini"
                src={`${BASE}pictures/places/${place}.webp`}
                width="800"
                height="450"
                alt=""
                loading="lazy"
              />
              <span className="board-place-name">{title}</span>
              {slug === here && <span className="board-here">You are here</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
