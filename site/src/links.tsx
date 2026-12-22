import type { ReactNode } from 'react';
import { en } from '../../apps/web/src/i18n/en.ts';
import type { TextKey } from '../../apps/web/src/i18n.tsx';
import sizes from '../../docs/pictures/sizes.json';

export const BASE = import.meta.env.BASE_URL;
export const REPO = 'https://github.com/t11z/plauderkiste';

export const href = (slug: string, id?: string): string => `${BASE}${slug ? `${slug}/` : ''}${id ? `#${id}` : ''}`;

/** A label of the interface, taken from its texts: when a button is renamed, the guide follows. */
export function Ui({ k }: { k: TextKey }) {
  return <b className="ui">{en[k]}</b>;
}

/** A link to another section of the guide. The build fails if it leads nowhere. */
export function To({ page, id, children }: { page: string; id?: string; children: ReactNode }) {
  return <a href={href(page, id)}>{children}</a>;
}

/** A link to a document in the repository. */
export function Doc({ file, children }: { file: string; children: ReactNode }) {
  return <a href={`${REPO}/blob/main/${file}`}>{children}</a>;
}

type ShotProps = {
  /** The file under docs/pictures, without its ending. */
  name: string;
  alt: string;
  caption?: ReactNode;
  /** A picture that stands beside text and not across the sheet. */
  narrow?: boolean;
};

/** Width and height of every picture, written by the script that takes them. */
const SIZES: Record<string, number[] | undefined> = sizes;

export function Shot({ name, alt, caption, narrow }: ShotProps) {
  const [width, height] = SIZES[name] ?? [];
  return (
    <figure className={narrow ? 'shot narrow' : 'shot'}>
      <img src={`${BASE}pictures/${name}.webp`} width={width} height={height} alt={alt} loading="lazy" />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="scroll">
      <table className="facts">
        <thead>
          <tr>
            {head.map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, row) => (
            // The rows are written in the source and never change their order.
            <tr key={row}>
              {cells.map((cell, column) =>
                column === 0 ? (
                  <th key={head[column]} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={head[column]}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Commands({ children }: { children: string }) {
  return (
    <pre className="commands">
      <code>{children}</code>
    </pre>
  );
}
