import { en as spoken } from '../../../apps/server/src/texts/en.ts';
import type { Chapter } from '../guide.ts';
import { Shot, Table, To, Ui } from '../links.tsx';

export const aVisit: Chapter = {
  slug: 'a-visit',
  title: 'A visit',
  place: 'box-room',
  cast: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'],
  lead: 'What your child sees and does, from tapping its picture to the last good night.',
  lines: [
    { by: 'bolle', text: 'Your child writes something, and one of us answers. Often two.' },
    { by: 'knurr', text: 'Click on one of us first, and the message goes to that one. Aye!' },
  ],
  sections: [
    {
      id: 'first-visit',
      title: 'The first visit',
      say: 'We introduce ourselves, and once we say that we tell your parents when we worry a lot.',
      words: 'start begin introduction hello greeting starter',
      body: (
        <>
          <p>
            It begins in the box room with Bolle, Pixel, Flora, Cap’n Knurr and Mimi. They introduce themselves, and one
            of them says a sentence that is always the same:
          </p>
          <blockquote>{spoken.parentsNotice}</blockquote>
          <p>
            From the second visit on there is a signpost in the corner. It leads to{' '}
            <To page="characters-and-places" id="signpost">
              other places and other friends
            </To>
            .
          </p>
        </>
      ),
    },
    {
      id: 'writing',
      title: 'Writing and being answered',
      say: 'Enter sends. Nobody interrupts while your child is still typing.',
      words: 'message send type chat emoji reaction paste copy autocorrect spelling mistakes correct address',
      body: (
        <>
          <Shot
            name="room"
            alt="The room: five characters on a rug, a speech bubble above one of them, and the box to write in below."
          />
          <p>
            A message goes to everyone. If your child clicks a character first, it goes to that one. The characters also
            talk to each other, and they wait while somebody is typing.
          </p>
          <p>
            Pasting, autocorrect and word suggestions are switched off, so every letter is typed. A misspelt word is not
            corrected. At most, a character uses it again, spelt right.
          </p>
          <p>Each bubble can be marked with one of five emojis. The characters see that and may pick it up.</p>
        </>
      ),
    },
    {
      id: 'reading-along',
      title: 'Reading along',
      say: 'Bubbles fill word by word, at the pace of the reading level you set.',
      words: 'read speed slow fast level history previous old messages scroll beginner fluent',
      body: (
        <>
          <Table
            head={['Reading level', 'Length of a bubble', 'Pace']}
            rows={[
              [<Ui key="1" k="children.readingLevel.1" />, 'up to 80 characters', 'slow'],
              [<Ui key="2" k="children.readingLevel.2" />, 'up to 110 characters', 'medium'],
              [<Ui key="3" k="children.readingLevel.3" />, 'up to 140 characters', 'brisk'],
            ]}
          />
          <p>
            Whatever went by too fast is under <Ui k="room.history" />. It reaches back as far as you keep the{' '}
            <To page="memory-and-privacy" id="wording">
              wording of the conversations
            </To>
            , which is 30 days unless you change it.
          </p>
        </>
      ),
    },
    {
      id: 'sound',
      title: 'Sound and reading aloud',
      say: 'Each of us babbles in a voice of our own. The loudspeaker next to the box turns it off.',
      words: 'noise volume mute quiet voice speak listen audio loud speaker',
      body: (
        <>
          <p>
            Each character babbles while its bubble fills, and it laughs or marvels with a recorded sound. The
            loudspeaker beside the box switches all of that off, on this device only.
          </p>
          <p>
            <Ui k="room.readAloud" /> is a button on the bubble. It appears on devices that have a voice of their own
            for the language of the room. If you would rather have your child read, switch it off in the parent area
            under <Ui k="readAloud.title" />.
          </p>
        </>
      ),
    },
    {
      id: 'silence',
      title: 'When nobody writes',
      say: 'We talk among ourselves a little. After ten quiet minutes the visit is over.',
      words: 'idle silent inactive pause tab open away nap wake',
      body: (
        <p>
          After 45 seconds of silence the characters talk among themselves, twice at most. After ten minutes the visit
          ends and they take a nap, and <Ui k="room.wake" /> begins a new one. A tab somebody forgot to close does not
          use up the time of the day.
        </p>
      ),
    },
    {
      id: 'leaving',
      title: 'The end of a visit',
      say: 'Your child goes out through the door, or the time is up and one of us says good night.',
      words: 'stop finish exit leave close goodbye end switch device another',
      body: (
        <>
          <p>
            <Ui k="room.leave" /> ends the visit. So does the{' '}
            <To page="time-and-cost" id="daily-limit">
              daily limit
            </To>
            . Afterwards the language model sums up the visit once, for the memory of the characters and for the line
            you find in the report.
          </p>
          <p>
            If your child opens its profile on a second device, the room moves there. The first one offers to take it
            back.
          </p>
        </>
      ),
    },
    {
      id: 'are-they-real',
      title: '“Are you real?”',
      say: 'We are computer characters. We say so when a child asks.',
      words: 'honest ai robot truth lie human real alive secret learning wrong mistakes',
      body: (
        <>
          <p>
            A child that asks is told that they are computer characters. Nobody mentions unasked that the room is meant
            to teach typing. Asked directly, they do not deny it.
          </p>
          <p>
            What they say comes from a language model, and some of it will be wrong. They are company to write with and
            a poor encyclopedia.
          </p>
        </>
      ),
    },
  ],
};
