import { QUEST_TYPES } from '@plauderkiste/shared';
import { en } from '../../../apps/web/src/i18n/en.ts';
import { GAMES } from '../content.ts';
import type { Chapter } from '../guide.ts';
import { Shot, Table, To, Ui } from '../links.tsx';

export const smallGamesAndStars: Chapter = {
  slug: 'small-games-and-stars',
  title: 'Small games and stars',
  place: 'garden',
  cast: ['gigi', 'nimbi', 'piko', 'quibbel'],
  lead: 'Now and then a character offers a small game. A finished game brings stars, and stars buy things for the room.',
  lines: [
    { by: 'gigi', text: 'Nobody has to play. A no is fine, and we go on talking.' },
    { by: 'piko', text: 'Special delivery: one to three stars for a finished game.' },
  ],
  sections: [
    {
      id: 'offers',
      title: 'How a game begins',
      say: 'One of us offers it in passing. Your child joins in, says no or just goes on talking.',
      words: 'quest task start offer refuse decline bored often frequency how many',
      body: (
        <>
          <p>
            A game is offered in the middle of a conversation, never as a greeting. Your child takes it up by simply
            starting. If it says no or talks about something else, nothing follows, and that game rests for three days.
          </p>
          <p>
            There are four games per visit at most, and none after your child has turned down two. When a child writes
            about a worry, a game that was on offer is dropped.
          </p>
        </>
      ),
    },
    {
      id: 'games',
      title: 'The 25 games',
      say: 'Twenty-five, in six kinds. Riddles, magic spells, a letter in a bottle, a story in chapters …',
      words: `list all quests catalogue ${GAMES.map(({ name }) => name).join(' ')}`,
      body: (
        <>
          <p>This is what your child hears when one is offered.</p>
          {QUEST_TYPES.map((type) => (
            <div key={type} className="kind">
              <h3>{en[`games.kind.${type}`]}</h3>
              <dl className="games">
                {GAMES.filter((game) => game.type === type).map(({ id, name, offer }) => (
                  <div key={id}>
                    <dt>{name}</dt>
                    <dd>“{offer}”</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </>
      ),
    },
    {
      id: 'stars',
      title: 'Stars for a game',
      say: 'One star for finishing. Two or three for writing about as much as usual, or more.',
      words: 'points reward score earn win count two three level',
      body: (
        <>
          <Table
            head={['Kind of game', 'One star', 'Two stars', 'Three stars']}
            rows={[
              [
                'Telling, inventing, explaining and so on',
                'finished',
                'at least 80 % of what your child usually writes',
                'at least 120 % of it',
              ],
              ['Words to type exactly', 'finished', 'right on a later try, or nearly right', 'right on the first try'],
              ['Riddles and counting questions', 'one answer right, or none', 'two right', 'three right'],
            ]}
          />
          <p>
            A child is measured against its own last ten games and nobody else’s. Words to type exactly take three tries
            at most. Then the treasure chest opens anyway.
          </p>
        </>
      ),
    },
    {
      id: 'shop',
      title: 'Star shop and album',
      say: 'Thirty things, from a sticker for one star to a rainbow for ten. What is bought stays.',
      words: 'buy spend price decoration sticker hat crown clothes accessory jar rainbow kite picture own',
      body: (
        <>
          <Shot
            name="shop"
            alt="The star shop with the shelf for the room: kite, balloon, rainbow, lantern and other things, each with its price in stars."
          />
          <p>
            Your child’s own picture next to the box opens the shop, from the first star on. There are decorations for
            the room, things for the characters to wear and stickers for an album. All thirty together cost 137 stars.
          </p>
          <p>
            Everything shows its price before it is taken, and nothing is sold back. The shop is the same every day.
            There is no streak to lose, no offer that runs out and no surprise pack.
          </p>
          <Shot
            name="album"
            alt="The album: stickers that were bought are in colour, the others pale with their price."
          />
        </>
      ),
    },
    {
      id: 'typing-practice',
      title: 'What this has to do with typing',
      say: 'Letters that are slow to find come up more often in the letter hunt. Nobody mentions it.',
      words: 'learn train training practice keys exercise adaptive weak secret purpose goal school',
      body: (
        <p>
          The games are the typing practice. If a letter takes your child longer than the others, the letter hunt asks
          for it more often. A child that hardly uses capitals is more likely to be asked for a name for something new,
          and one that avoids digits meets the number robot. The model is not told why. What was measured is in{' '}
          <To page="the-report" id="what-is-measured">
            the report
          </To>
          .
        </p>
      ),
    },
    {
      id: 'switching-off',
      title: 'Switching games off',
      say: 'Each of the six kinds can be switched off for each child. All of them, if you like.',
      words: 'disable turn off stop no games parent settings forbid',
      body: (
        <p>
          In the parent area under <Ui k="children.title" />, <Ui k="children.games" />, you untick the kinds you do not
          want. A game that is under way ends quietly. Without any, the room is conversation only, and there are no new
          stars.
        </p>
      ),
    },
  ],
};
