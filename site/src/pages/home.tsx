import { Contents } from '../Contents.tsx';
import type { Line } from '../guide.ts';
import { Doc, href, REPO, To } from '../links.tsx';
import { CHAPTERS } from './index.ts';

export const HOME = {
  title: 'Plauderkiste: the user guide',
  description:
    'Plauderkiste is a room full of computer characters that children between six and ten write with, on your own server. This guide is for the grown-ups.',
  place: 'box-room',
  cast: ['bolle', 'pixel', 'flora', 'knurr', 'mimi'],
  lines: [
    { by: 'bolle', text: 'Come in! Ask us something, or scroll down. We know the whole guide.' },
    { by: 'mimi', text: 'Um ... this page is for the grown-ups. But we like visitors.' },
  ] satisfies Line[],
};

export function HomeArticle() {
  return (
    <>
      <section className="page" aria-labelledby="what-it-is">
        <h2 id="what-it-is">A room to write with</h2>
        <p>
          Children between six and ten write with a handful of computer characters. The characters answer, talk to each
          other, remember things and now and then offer a small game. Along the way a child learns to type, and nobody
          calls it an exercise.
        </p>
        <p>
          It runs on a server of your own, for one household, in eight languages. It is free software. You bring a
          language model, from a provider or on your own hardware. “Plauderkiste” is German for “chatterbox”.
        </p>
        <p className="actions">
          <a className="button button-primary" href={href('setting-up')}>
            Set it up
          </a>
          <a className="button" href={href('a-visit')}>
            See what a visit is like
          </a>
          <a className="button" href={REPO}>
            Source code
          </a>
        </p>
      </section>

      <Contents
        chapters={CHAPTERS.map(({ slug, title, place }) => ({ slug, title, place }))}
        heading="Where do we go?"
      />

      <section className="page" aria-labelledby="before">
        <h2 id="before">Before a child uses it</h2>
        <ul>
          <li>
            With a cloud provider, what your child writes leaves your network and is processed under that provider’s
            terms. Google’s terms for the Gemini API exclude services for people under 18. A{' '}
            <To page="setting-up" id="language-model">
              local model
            </To>{' '}
            keeps everything at home.
          </li>
          <li>
            A language model can miss a worry, see one where there is none, and say things that are wrong. The{' '}
            <To page="worries" id="notes">
              notes for parents
            </To>{' '}
            help and do not replace being around.
          </li>
          <li>Only the German texts have been proofread by a native speaker.</li>
          <li>
            The characters have been tried with one model, Claude Haiku, in German and English and with a scripted
            child. No real child has played yet. What is open is listed in the{' '}
            <Doc file="docs/SPECIFICATION.md#203-open">specification</Doc>.
          </li>
        </ul>
      </section>
    </>
  );
}
