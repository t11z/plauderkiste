import { CHARACTERS, homeOf, hosts, introOf, PLACES } from '../content.ts';
import type { Chapter } from '../guide.ts';
import { BASE, Shot, Ui } from '../links.tsx';

export const charactersAndPlaces: Chapter = {
  slug: 'characters-and-places',
  title: 'Characters and places',
  place: 'tree-house',
  cast: ['flora', 'zipp', 'suri'],
  lead: 'Your child decides where the room plays and who is in it. What you can do is exclude characters.',
  lines: [
    { by: 'flora', text: 'Aha! Twenty of us and eight places, and your child picks both.' },
    { by: 'suri', text: 'I have a clue. The button below opens the real picture board.' },
  ],
  sections: [
    {
      id: 'signpost',
      title: 'The signpost',
      say: 'A tap on the signpost opens the picture board: first the place, then three to seven friends.',
      words: 'board change choose select friends cast switch background chair seat',
      body: (
        <>
          <p>
            The signpost opens a board with two pages, one for the place and one for the friends. Three to seven chairs
            can be taken. The door at the bottom leads there, and everyone walks in.
          </p>
          <p className="needs-js">
            <button type="button" className="button button-primary" data-do="board">
              Open the board
            </button>{' '}
            It is the one from the room, and the room above this text follows it.
          </p>
          <Shot
            name="board-friends"
            alt="The second page of the picture board: seven chairs, five of them taken, and the faces of all twenty characters."
          />
          <p>
            History, stars and memory come along to every place. A character that was not picked is away travelling, and
            it remembers your child when it comes back.
          </p>
        </>
      ),
    },
    {
      id: 'characters',
      title: 'The twenty characters',
      say: 'We are twenty. Each of us talks differently and brings different games.',
      words: `who list all animals ${CHARACTERS.map(({ name, role }) => `${name} ${role}`).join(' ')}`,
      body: (
        <ul className="people">
          {CHARACTERS.map(({ id, name }) => (
            <li key={id} id={id}>
              <svg className="face" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                <use href={`#face-${id}`} width="100" height="100" />
              </svg>
              <div>
                <h3>{name}</h3>
                <p>{introOf(id)}</p>
                <p className="aside">
                  {[
                    homeOf(id) && `At home: ${homeOf(id)}`,
                    ['bolle', 'pixel', 'flora', 'knurr', 'mimi'].includes(id) && 'there on the first visit',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: 'places',
      title: 'The eight places',
      say: 'Four places are open from the start. The other four cost 40 stars each.',
      words: `background scene room world price unlock ${PLACES.map(({ name }) => name).join(' ')}`,
      body: (
        <>
          <ul className="scenery">
            {PLACES.map(({ id, name, price }) => (
              <li key={id}>
                <img src={`${BASE}pictures/places/${id}.webp`} width="800" height="450" alt="" loading="lazy" />
                <h3>{name}</h3>
                <p>{price === 0 ? 'Open from the start.' : `${price} stars.`}</p>
                <p className="aside">
                  {hosts(id).length > 0 ? `At home: ${hosts(id).join(', ')}` : 'Where the first visit plays'}
                </p>
              </li>
            ))}
          </ul>
          <p>
            Whoever is at home in a place has the first word there. The window and the sky follow the clock: in the
            evening the lamps are lit, and after dark the dome of the observatory opens.
          </p>
        </>
      ),
    },
    {
      id: 'excluding',
      title: 'Excluding a character',
      say: 'Under “Characters” you untick a character. For your child it is away travelling.',
      words: 'block ban remove forbid hide scary dislike parent',
      body: (
        <p>
          If your child should not meet a character, untick it in the parent area under <Ui k="children.title" />,{' '}
          <Ui k="children.characters" />. It leaves before the next scene and is gone from the board. At least three
          have to stay.
        </p>
      ),
    },
  ],
};
