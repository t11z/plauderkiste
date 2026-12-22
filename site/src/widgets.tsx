import { fillText, type Language, QUEST_TYPES } from '@plauderkiste/shared';
import type { ReactNode } from 'react';
import type { Translate } from '../../apps/web/src/i18n.tsx';
import type { InterfaceTexts } from '../text/en/interface.ts';
import { HOME } from './chapters.ts';
import type { Content } from './content.ts';
import { BASE } from './links.ts';

/** A list the guide makes from the content of the product. A text calls it by its name in braces. */
export type Widget = {
  view: ReactNode;
  /** What somebody may ask for to get here, added to the words of the section. */
  words: string;
};

export function widgetsIn(language: Language, content: Content, texts: InterfaceTexts, t: Translate) {
  const { characters, places, games, helplines, hosts, homeOf, introOf } = content;
  const fill = (key: keyof InterfaceTexts, values: Record<string, string | number>) =>
    fillText(texts[key], values, language);
  const listed = (parts: (string | false | undefined)[]) => parts.filter(Boolean).join(', ');

  const widgets: Record<string, Widget> = {
    characters: {
      words: characters.map(({ name, role }) => `${name} ${role}`).join(' '),
      view: (
        <ul className="people">
          {characters.map(({ id, name }) => {
            const home = homeOf(id);
            return (
              <li key={id} id={id}>
                <svg className="face" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                  <use href={`#face-${id}`} width="100" height="100" />
                </svg>
                <div>
                  <h3>{name}</h3>
                  <p>{introOf(id)}</p>
                  <p className="aside">
                    {listed([home && fill('livesIn', { place: home }), HOME.cast.includes(id) && texts.firstVisit])}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ),
    },
    places: {
      words: places.map(({ name }) => name).join(' '),
      view: (
        <ul className="scenery">
          {places.map(({ id, name, price }) => (
            <li key={id}>
              <img src={`${BASE}pictures/places/${id}.webp`} width="800" height="450" alt="" loading="lazy" />
              <h3>{name}</h3>
              <p>{price === 0 ? texts.openPlace : fill('price', { count: price })}</p>
              <p className="aside">
                {hosts(id).length > 0 ? fill('atHome', { names: listed(hosts(id)) }) : texts.firstVisitHere}
              </p>
            </li>
          ))}
        </ul>
      ),
    },
    games: {
      words: games.map(({ name }) => name).join(' '),
      view: QUEST_TYPES.map((type) => (
        <div key={type} className="kind">
          <h3>{t(`games.kind.${type}`)}</h3>
          <dl className="games">
            {games
              .filter((game) => game.type === type)
              .map(({ id, name, offer }) => (
                <div key={id}>
                  <dt>{name}</dt>
                  <dd>{fill('quote', { text: offer })}</dd>
                </div>
              ))}
          </dl>
        </div>
      )),
    },
    helplines: {
      words: helplines.map(({ country, name }) => `${country} ${name}`).join(' '),
      view: (
        <div className="scroll">
          <table className="facts">
            <thead>
              <tr>
                <th scope="col">{texts.country}</th>
                <th scope="col">{texts.helpline}</th>
                <th scope="col">{texts.number}</th>
              </tr>
            </thead>
            <tbody>
              {helplines.map(({ country, name, number }) => (
                <tr key={country}>
                  <th scope="row">{country}</th>
                  <td>{name}</td>
                  <td>
                    <span className="number">{number}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    },
  };
  return widgets;
}
