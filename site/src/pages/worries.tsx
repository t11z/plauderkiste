import { HELPLINES } from '../content.ts';
import type { Chapter } from '../guide.ts';
import { Doc, Shot, Table, To, Ui } from '../links.tsx';

export const worries: Chapter = {
  slug: 'worries',
  title: 'Worries',
  place: 'reading-corner',
  cast: ['mimi', 'theo', 'kiki'],
  lead: 'What happens when your child writes about something that weighs on it, what you are told, and what the room cannot do.',
  lines: [
    { by: 'mimi', text: 'We never promise a child to keep a secret from you.' },
    { by: 'theo', text: 'First we comfort. Then we say, once, who could help.' },
  ],
  sections: [
    {
      id: 'in-the-room',
      title: 'What happens in the room',
      say: 'We comfort first. Then one of us says, once, that it is good to tell a grown-up.',
      words:
        'sad afraid bullying violence self-harm stranger danger emergency help card serious comfort suicide suicidal hurt hit depressed',
      body: (
        <>
          <p>
            The characters take the child’s side, comfort it and then encourage it, once, to talk to somebody it trusts.
            They do not repeat the advice unless the child comes back to it.
          </p>
          <p>
            With a serious worry a card appears above their heads and stays until the visit is over. It names the child
            helpline of your country. Violence, self-harm and contact by strangers always count as serious.
          </p>
          <Shot
            name="help-card"
            alt="The room with the help card: “You are not alone with this. Talk to a grown-up you trust.” and the number of a child helpline."
          />
        </>
      ),
    },
    {
      id: 'notes',
      title: 'What you are told',
      say: 'The day and the topic. For a serious worry also one sentence and a tip for the talk with your child.',
      words: 'notification alert message parent informed inform report topic paraphrase tip home family abuse',
      body: (
        <>
          <Table
            head={['Worry', 'What the note in the report says']}
            rows={[
              [<Ui key="mild" k="notes.level.mild" />, 'Date and topic.'],
              ['Serious', 'Date, topic, one sentence in other words than the child’s, and a tip for the conversation.'],
              ['Serious, about the home', 'Date and topic. No sentence, and no topics for that visit.'],
            ]}
          />
          <Shot
            name="notes"
            alt="Notes about worries in the report, each with date and topic, one with a sentence and a tip."
          />
          <p>
            A note about the home leaves out the sentence for a reason: if a child is afraid of somebody at home, that
            person may be the one who reads it. The characters then name trusted people outside the family.
          </p>
          <p>
            Notes are kept for 90 days. The tips are general, and nobody with a background in child psychology has
            reviewed them.
          </p>
        </>
      ),
    },
    {
      id: 'switches',
      title: 'Three switches for more',
      say: 'Show the wording, read each message twice, or have an address called. All three start switched off.',
      words: 'webhook ntfy push email sms notify phone second check wording quote verbatim wrote settings',
      body: (
        <>
          <p>
            They are in the parent area under <Ui k="worries.title" />.
          </p>
          <Table
            head={['Switch', 'What it does']}
            rows={[
              [
                <Ui key="wording" k="worries.verbatimTitle" />,
                'A serious note also shows what the child wrote, as long as the message is still stored. This never applies to notes about the home, and switching it on is logged with your name.',
              ],
              [
                <Ui key="check" k="worries.checkTitle" />,
                'The model reads each message a second time, only for worries. That is one more call per message. In the one measurement so far it found nothing that the first reading had missed.',
              ],
              [
                <Ui key="hook" k="worries.hookTitle" />,
                <>
                  A serious note calls an address, for example your own{' '}
                  <Doc file="docs/OPERATIONS.md#10-notifications">notification service</Doc>. It receives one fixed
                  sentence without a name or a topic. Without it you learn of a note when you open the parent area.
                </>,
              ],
            ]}
          />
        </>
      ),
    },
    {
      id: 'helplines',
      title: 'The helplines',
      say: 'Sixteen countries have a number we checked. Pick yours in the parent area.',
      words: `phone number call country hotline ${HELPLINES.map(({ country, name }) => `${country} ${name}`).join(' ')}`,
      body: (
        <>
          <Table
            head={['Country', 'Helpline', 'Number']}
            rows={HELPLINES.map(({ country, name, number }) => [
              country,
              name,
              <span key="number" className="number">
                {number}
              </span>,
            ])}
          />
          <p>
            Each entry was checked against the site of the organisation or authority in December 2026. In Brazil and
            Turkey it is a general line of the state that also takes calls from children. If your country is missing or
            you have not chosen one, the card only points to grown-ups the child trusts.
          </p>
        </>
      ),
    },
    {
      id: 'limits',
      title: 'What the room cannot do',
      say: 'We can miss a worry, and we can see one where there is none. We do not replace you.',
      words: 'miss fail wrong false alarm reliable trust therapy replace responsibility safe',
      body: (
        <>
          <p>
            A language model decides whether a message sounds like a worry. It will miss some and report others that are
            none. No note means that nothing was noticed, and that is all it means.
          </p>
          <p>
            What each mark means and how the model is told to judge is in the{' '}
            <Doc file="docs/SPECIFICATION.md#10-protecting-the-child">specification</Doc>. What parents can read
            otherwise is under{' '}
            <To page="memory-and-privacy" id="wording">
              the wording of conversations
            </To>
            .
          </p>
        </>
      ),
    },
  ],
};
