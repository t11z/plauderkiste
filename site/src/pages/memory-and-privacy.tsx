import type { Chapter } from '../guide.ts';
import { Doc, Table, To, Ui } from '../links.tsx';

export const memoryAndPrivacy: Chapter = {
  slug: 'memory-and-privacy',
  title: 'Memory and privacy',
  place: 'cutter',
  cast: ['knurr', 'okto', 'lotte'],
  lead: 'What the characters remember, what your server keeps and for how long, and what leaves the house.',
  lines: [
    { by: 'knurr', text: 'What’s said on this ship stays on this ship. Unless ye hired a cloud.' },
    { by: 'lotte', text: 'What did the backup say to the delete button? You missed a spot!' },
  ],
  sections: [
    {
      id: 'memory',
      title: 'What the characters remember',
      say: 'Your last three visits, up to forty facts, and what is still to come. The football match, for example.',
      words: 'remember forget know facts dog pet name friend recall previous',
      body: (
        <>
          <p>
            After each visit the language model sums it up. The characters know the last three visits, up to 40 short
            facts (“has a rabbit”) and up to eight things that are still open (“the match is on Saturday”). They share
            what they know, so a child does not have to tell everything twice. Brothers and sisters have separate
            memories.
          </p>
          <p>
            Surnames, addresses and phone numbers are not to be remembered. Phone numbers are filtered by the program.
            For the rest there is an instruction to the model and no guarantee. A worry is kept for 14 days as a hint
            without details, so that nobody brings it up clumsily.
          </p>
        </>
      ),
    },
    {
      id: 'reset',
      title: 'Resetting the memory',
      say: 'One button, and we know nothing of earlier visits. Stars and things stay.',
      words: 'forget erase clear wipe delete memory start over again undo',
      body: (
        <p>
          <Ui k="children.resetMemory" /> stands next to each child. It cannot be undone. Stars, things from the shop
          and the typing progress stay. You can reset the memory and not read it: what a child told the characters is
          not shown to you.
        </p>
      ),
    },
    {
      id: 'wording',
      title: 'The wording of conversations',
      say: 'Thirty days. You can choose anything from zero to ninety.',
      words:
        'history transcript log read messages chat keep store retention verbatim spy see wrote written what my child wrote',
      body: (
        <>
          <p>
            The room keeps what was written so that your child can read it again. After 30 days it is deleted. Under{' '}
            <Ui k="retention.title" /> you can choose up to 90 days, or <Ui k="retention.visit" />.
          </p>
          <p>
            The parent area does not show the conversations. Nothing enforces that, though: whoever opens the child’s
            profile on a paired device can read the history there.
          </p>
        </>
      ),
    },
    {
      id: 'stored',
      title: 'What is stored, and for how long',
      say: 'It depends: the wording thirty days, notes ninety, topics a year, stars until you delete the profile.',
      words: 'data database gdpr dsgvo retention storage keep days months protection',
      body: (
        <>
          <Table
            head={['What', 'How long']}
            rows={[
              ['Wording of the conversations', '30 days, or 0 to 90 as you choose'],
              ['Notes about worries', '90 days'],
              ['Topics of the visits', '12 months'],
              ['What the model cost', '13 months'],
              ['What parents changed', '12 months'],
              ['Memory of the characters', 'until you reset it'],
              ['Typing progress, stars, things from the shop', 'until you delete the profile'],
            ]}
          />
          <p>
            All of it is in one database on your server. It is not encrypted, except for the keys of the providers. The
            full list is in the <Doc file="docs/SPECIFICATION.md#16-data-and-privacy">specification</Doc>.
          </p>
        </>
      ),
    },
    {
      id: 'leaving-home',
      title: 'What leaves the house',
      say: 'With a cloud model: what your child writes. With Ollama: nothing.',
      words: 'cloud provider server internet send telemetry tracking third party usa share upload offline',
      body: (
        <>
          <p>
            With Anthropic, OpenAI or Google, every message goes to that provider, together with the nickname, the last
            lines and the memory. What happens to it there is up to{' '}
            <To page="setting-up" id="language-model">
              the provider’s terms
            </To>
            . With Ollama it stays on your hardware.
          </p>
          <p>
            Beyond that there is only the{' '}
            <To page="worries" id="switches">
              notification
            </To>
            , if you set one up. The program sends no usage data and does not look for updates. Fonts, pictures and
            sounds come from your own server.
          </p>
        </>
      ),
    },
    {
      id: 'deleting',
      title: 'Deleting a child’s profile',
      say: 'Everything of that child is gone from the database. Your backups still have it.',
      words: 'remove erase account child right to be forgotten backup permanently',
      body: (
        <p>
          <Ui k="app.remove" /> next to the child deletes everything that belongs to it. One line stays for twelve
          months in the list of what parents changed, with the nickname and the date. Backups made earlier keep the data
          until you delete them.
        </p>
      ),
    },
  ],
};
