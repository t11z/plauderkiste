import type { Chapter } from '../guide.ts';
import { Shot, Table, To, Ui } from '../links.tsx';

export const theReport: Chapter = {
  slug: 'the-report',
  title: 'The report',
  place: 'observatory',
  cast: ['luna', 'hugo', 'sputnik'],
  lead: 'How typing develops and what the visits were about. It names topics and never quotes your child.',
  lines: [
    { by: 'luna', text: 'Compare your child with last month. Never with another child.' },
    { by: 'sputnik', text: 'Roger. And not one quote from the conversations. Over.' },
  ],
  sections: [
    {
      id: 'visits',
      title: 'What the visits were about',
      say: 'For each visit: the day, how long it was, the topics in a few words and the games.',
      words: 'topic summary conversation talk about read what did child say wrote spy quote session overview',
      body: (
        <>
          <p>
            <Ui k="children.report" /> stands next to each child in the parent area. At the top are the last visit, the
            time in the room this week and the notes about worries, if there are any. The list of visits comes last.
          </p>
          <Shot
            name="visits"
            alt="The list of visits in the report: date, length, a line with the topics and the games that were finished."
          />
          <p>
            The line with the topics is written by the language model after the visit. A worry is left out of it and
            becomes a{' '}
            <To page="worries" id="notes">
              note of its own
            </To>
            .
          </p>
        </>
      ),
    },
    {
      id: 'progress',
      title: 'Typing progress',
      say: 'Four charts over half a year: speed, corrections, amount and time.',
      words: 'chart graph trend fast faster type better improve speed errors mistakes accuracy week statistics numbers',
      body: (
        <>
          <Shot
            name="typing"
            alt="Four small charts over 26 weeks: speed, corrections, amount typed and typing time."
          />
          <Table
            head={['Chart', 'What it counts']}
            rows={[
              [
                <Ui key="speed" k="typing.speed" />,
                'Keystrokes per minute of typing. A pause of more than four seconds is thinking and is left out.',
              ],
              [<Ui key="corrections" k="typing.corrections" />, 'Deleted characters per 100 keystrokes.'],
              [<Ui key="strokes" k="typing.strokes" />, 'Keystrokes per week.'],
              [<Ui key="minutes" k="typing.minutes" />, 'Minutes of typing per week.'],
            ]}
          />
          <p>
            The large number is the last four weeks, the small one the four weeks before. Neither is marked as good or
            bad: fewer corrections can mean more care, or a child that no longer dares. A week with fewer than 50
            keystrokes shows no speed. There is no average for the age to compare with.
          </p>
        </>
      ),
    },
    {
      id: 'keyboard',
      title: 'The picture of the keyboard',
      say: 'The darker a key, the longer your child looks for it, compared with its own average.',
      words: 'heatmap keys colour color dark slow letter layout qwertz qwerty azerty finger',
      body: (
        <>
          <Shot
            name="keyboard"
            alt="A keyboard whose keys are tinted in five steps, from found quickly to takes longer."
          />
          <p>
            It covers the last four weeks. The labels come from what your child typed, so the picture matches the
            keyboard at home, whichever layout it has. Pointing at a key shows its numbers. A key with fewer than five
            keystrokes stays without a colour.
          </p>
        </>
      ),
    },
    {
      id: 'milestones',
      title: 'Milestones',
      say: 'Capitals, punctuation, special letters, digits. Each counts from the third message that has one.',
      words: 'achievement goal reached first umlaut accent comma full stop number shift',
      body: (
        <p>
          There are four: <Ui k="milestones.capitals" />, <Ui k="milestones.punctuation" />,{' '}
          <Ui k="milestones.special" /> such as ä or ç, and <Ui k="milestones.digits" />. One is reached with the third
          message that contains it, and the report keeps the day. Your child is not told.
        </p>
      ),
    },
    {
      id: 'what-is-measured',
      title: 'What is measured',
      say: 'Sums per key and week. Which key came when is never recorded.',
      words: 'privacy keylogger log track record biometric touch screen tablet glass data typing',
      body: (
        <>
          <p>
            The browser adds up while your child types: which key how often, how long it took on average, how often it
            was taken back. Only the sums are sent to your server, and nothing of them to the language model. The order
            of the keys is not kept, because the rhythm of typing identifies a person.
          </p>
          <p>
            Typing on a touch screen is not measured. If your child mostly does that, the report says so instead of
            showing numbers.
          </p>
        </>
      ),
    },
  ],
};
