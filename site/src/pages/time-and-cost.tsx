import type { Chapter } from '../guide.ts';
import { Shot, Table, Ui } from '../links.tsx';

export const timeAndCost: Chapter = {
  slug: 'time-and-cost',
  title: 'Time and cost',
  place: 'bakery',
  cast: ['bolle', 'hugo'],
  lead: 'Two limits you can set: minutes per day for each child, and dollars per month for the language model.',
  lines: [
    { by: 'bolle', text: 'When the time is up, one of us says good night, and we all go to sleep.' },
    { by: 'hugo', text: 'Every call is on my list. With its price. In dollars.' },
  ],
  sections: [
    {
      id: 'daily-limit',
      title: 'The daily limit',
      say: 'Thirty minutes a day, unless you set something else: 10 to 120, or no limit.',
      words: 'screen time minutes hour long play playing extend more today bedtime end stop children per day',
      body: (
        <>
          <p>
            Each child starts with 30 minutes a day. In the parent area under <Ui k="children.title" />,{' '}
            <Ui k="children.time" />, you choose between 10 and 120 minutes or <Ui k="time.none" />. A change applies at
            once. A button there adds 15 minutes for today, more than once if you like.
          </p>
          <p>
            Three minutes before the end the characters begin to wind down, and no new game starts. Then one of them
            says good night and the room sleeps until tomorrow. There is no countdown on the screen.
          </p>
          <Shot
            name="night"
            alt="The sleeping room: all characters have their eyes closed, and a line says that everyone is asleep."
          />
          <p>
            A message your child sends within two minutes after the end is still answered, in case it was an important
            one.
          </p>
        </>
      ),
    },
    {
      id: 'asleep',
      title: 'Why everybody is asleep',
      say: 'The time of the day is used up, or the budget is. The sentence in the room tells which.',
      words: 'sleeping night does not work not answering locked wake why closed tired',
      body: (
        <>
          <Table
            head={['What the room says', 'Reason', 'What wakes it']}
            rows={[
              [
                <Ui key="night" k="room.night" />,
                'The daily limit is reached.',
                'The next day, or more minutes from you.',
              ],
              [<Ui key="pause" k="room.pause" />, 'The budget is reached.', 'The next period, or a higher budget.'],
              [<Ui key="nap" k="room.asleep" />, 'Ten minutes without a message.', 'Your child, with one tap.'],
              [
                <Ui key="rest" k="room.resting" />,
                'The language model did not answer three times in a row.',
                'The next message. The parent area says what is wrong.',
              ],
            ]}
          />
        </>
      ),
    },
    {
      id: 'price',
      title: 'What a visit costs',
      say: 'About two US cents with a small model. With a middle-sized one it is 30 to 40.',
      words: 'price money expensive cheap dollar euro bill invoice pay cent free tokens',
      body: (
        <>
          <Table
            head={['Model', 'A visit with 40 messages']}
            rows={[
              ['Small class, for example Claude Haiku', 'about 2 US cents'],
              ['Middle class, for example Claude Sonnet', '30 to 40 US cents'],
              ['Ollama on your own hardware', 'your electricity'],
            ]}
          />
          <p className="aside">At prices of December 2026.</p>
          <p>Plauderkiste itself costs nothing. You pay the provider of the model, on an account of your own.</p>
        </>
      ),
    },
    {
      id: 'overview',
      title: 'The cost overview',
      say: 'What was spent since the start of the month, on which child, for what, and where it is heading.',
      words: 'usage statistics month period breakdown projection per child estimate',
      body: (
        <>
          <Shot
            name="cost"
            alt="The cost overview: the amount since the start of the period, a projection, the budget and a table by child, task and model."
          />
          <p>
            <Ui k="cost.title" /> in the parent area splits the amount by child, by task and by model. A period starts
            on the first of the month or on the day you choose. The figures are an estimate from a price list that comes
            with the version. For a model without a price you can enter one. The invoice of the provider is what counts.
          </p>
        </>
      ),
    },
    {
      id: 'budget',
      title: 'Setting a budget',
      say: 'You name an amount. At 80 percent I warn you, and if you want, the room rests at 100.',
      words: 'limit maximum cap stop spending warning control',
      body: (
        <>
          <p>
            <Ui k="cost.setBudget" /> takes an amount per period. From 80 percent of it the overview shows a warning.
            With the box ticked, the characters rest once the amount is reached, for all children, until the next
            period.
          </p>
          <p>
            The stop can be off by a few cents, because it is checked after each call. Set a spending limit with the
            provider as well. That one holds even if something here goes wrong.
          </p>
        </>
      ),
    },
  ],
};
