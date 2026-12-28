import type { Emoji } from '@plauderkiste/shared';
import { fillText } from '@plauderkiste/shared';
import { lazy, type MouseEvent, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Translate } from '../../apps/web/src/i18n.tsx';
import { afterDusk, type Figures, Stage, timeOfDay } from '../../apps/web/src/room/Stage.tsx';
import type { RoomSound } from '../../apps/web/src/room/sound.ts';
import { AskBar } from './AskBar.tsx';
import { Contents } from './Contents.tsx';
import type { Entry, Line, PageData, SearchFile } from './guide.ts';
import { Corner, Languages } from './Languages.tsx';
import { href, REPO } from './links.ts';
import { type Search, searcher } from './search.ts';
import { useGuideRoom } from './useGuideRoom.ts';

const PictureBoard = lazy(() =>
  import('../../apps/web/src/room/Board.tsx').then(({ PictureBoard }) => ({ default: PictureBoard })),
);

/** Everyone listens for this long after the last keystroke, as in the room. */
const LISTENING = 1500;

/** Where this visitor's choice about the sound is kept while the guide is open. */
const SOUND_KEY = 'plauderkiste.guide.sound';

let index: Promise<Search> | null = null;
/** The index is fetched when somebody begins to type. */
function loadIndex({ language }: PageData): Promise<Search> {
  index ??= fetch(`${href(language, '')}search.json`)
    .then((response) => response.json() as Promise<SearchFile>)
    .then(searcher);
  return index;
}

type GuideProps = {
  page: PageData;
  /** The text of the page as finished HTML. The browser takes over what the build wrote. */
  article: string;
  /** The labels of the product in the language of the page. */
  t: Translate;
};

export function Guide({ page, article, t }: GuideProps) {
  const { language, texts } = page;
  const figures = useRef<Figures>(new Map()).current;
  const sound = useRef<RoomSound | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const { state, ask, tap, react, move, open } = useGuideRoom(page, figures, sound);
  const { snapshot } = state;

  /** In the guide a tap on a character does not address a message, and the signpost leads to the chapters. */
  const guideTexts = useCallback<Translate>(
    (key, values) => {
      if (key === 'room.pick' && values) return fillText(texts.pick, values, language);
      if (key === 'board.open') return texts.signpost;
      return t(key, values);
    },
    [language, t, texts],
  );

  // Written at build time by daylight. The clock of the visitor takes over once the page is alive.
  const [hour, setHour] = useState(12);
  useEffect(() => {
    const look = () => setHour(new Date().getHours());
    look();
    const timer = window.setInterval(look, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [listening, setListening] = useState(false);
  const quiet = useRef(0);
  const onKey = useCallback(
    (hasText: boolean) => {
      void loadIndex(page).catch(() => undefined);
      window.clearTimeout(quiet.current);
      setListening(hasText);
      if (hasText) quiet.current = window.setTimeout(() => setListening(false), LISTENING);
    },
    [page],
  );

  const [reply, setReply] = useState<{ line: Line; found: Entry[] } | null>(null);
  const turn = useRef(0);
  const onAsk = useCallback(
    (question: string) => {
      setListening(false);
      setReply(null);
      const by = page.speakers[turn.current++ % page.speakers.length] ?? 'bolle';
      const answer = loadIndex(page)
        .then(({ find, greets }) => {
          const found = find(question);
          return { found, text: found[0]?.say ?? (greets(question) ? texts.hello : texts.unknown) };
        })
        .catch(() => ({ found: [], text: texts.unknown }))
        .then(({ found, text }) => ({ found, line: { by, text } }));
      ask(
        question,
        answer.then(({ line }) => line),
      );
      void answer.then(setReply);
    },
    [ask, page, texts],
  );

  // Whoever has scrolled down to the text does not see the room: the answer then stands above the box.
  const frame = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? true), {
      threshold: 0.6,
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const taps = useRef(new Map<string, number>()).current;
  const onPick = useCallback(
    (id: string) => {
      const lines = page.chatter[id] ?? [];
      const count = taps.get(id) ?? 0;
      taps.set(id, count + 1);
      const text = lines[count % lines.length];
      if (text) tap({ by: id, text });
    },
    [page.chatter, tap, taps],
  );
  const onReact = useCallback((id: string, emoji: Emoji | null) => react(id, emoji), [react]);

  const contents = useRef<HTMLDialogElement>(null);
  const openContents = useCallback(() => contents.current?.showModal(), []);

  // The board of the room itself, on the page that explains it. The button is part of the text.
  const [boardOpen, setBoardOpen] = useState(false);
  const onArticleClick = useCallback((event: MouseEvent) => {
    if ((event.target as Element).closest('[data-do="board"]')) setBoardOpen(true);
  }, []);

  // Silent until somebody asks for sound. The choice lasts as long as the guide is open.
  const startSound = useCallback(async () => {
    const { RoomSound } = await import('../../apps/web/src/room/sound.ts');
    sound.current ??= new RoomSound();
    sound.current.setEnabled(true);
  }, []);
  useEffect(() => {
    let wanted = false;
    try {
      wanted = sessionStorage.getItem(SOUND_KEY) === 'on';
    } catch {
      // Without storage every page begins in silence.
    }
    if (wanted) {
      setSoundOn(true);
      void startSound();
    }
    const wake = () => sound.current?.unlock();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      sound.current?.close();
      sound.current = null;
    };
  }, [startSound]);
  const toggleSound = useCallback(() => {
    const on = !soundOn;
    setSoundOn(on);
    try {
      sessionStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // The choice then holds for this page.
    }
    if (on) void startSound();
    else {
      sound.current?.close();
      sound.current = null;
    }
  }, [soundOn, startSound]);

  if (!snapshot) return null;
  const home = page.slug === '';

  return (
    <div
      className={`guide room-view${home ? ' is-home' : ''}`}
      data-tod={timeOfDay(hour)}
      data-dusk={afterDusk(hour) ? '' : undefined}
      data-place={snapshot.place.art}
    >
      <div className="stage-frame" ref={frame}>
        <Stage
          state={state}
          picked={null}
          typing={listening}
          figures={figures}
          onPick={onPick}
          onReact={onReact}
          onSignpost={openContents}
          reader={null}
          t={guideTexts}
        />
        {home && (
          <>
            <h1 className="sign">
              <span className="sign-name">Plauderkiste</span> <span className="sign-what">{texts.sign}</span>
            </h1>
            <Corner page={page} />
          </>
        )}
      </div>

      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a button turns keys into clicks by itself */}
      <main
        className="pages"
        onClick={onArticleClick}
        // The text of this page, rendered from the source of the guide at build time.
        dangerouslySetInnerHTML={{ __html: article }}
      />

      <footer className="page-foot">
        <nav aria-label={texts.language}>
          <Languages page={page} />
        </nav>
        <p>
          <a href={REPO}>{texts.source}</a>
          <a href={`${REPO}/blob/main/docs/OPERATIONS.md`} hrefLang="en">
            {texts.operations}
          </a>
          <a href={`${REPO}/blob/main/docs/SPECIFICATION.md`} hrefLang="en">
            {texts.specification}
          </a>
          <a href={`${REPO}/issues`}>{texts.problem}</a>
        </p>
      </footer>

      <AskBar
        page={page}
        onAsk={onAsk}
        onKey={onKey}
        onContents={openContents}
        sound={soundOn}
        onToggleSound={toggleSound}
        reply={reply}
        speaker={snapshot.characters.find(({ id }) => id === reply?.line.by) ?? null}
        spoken={!inView}
        onDismiss={() => setReply(null)}
      />

      <dialog
        className="board"
        ref={contents}
        aria-label={texts.chaptersTitle}
        // A click beside the card closes it: only the backdrop reports the dialog itself as its target.
        onClick={(event) => event.target === contents.current && contents.current?.close()}
        onKeyDown={() => undefined}
      >
        <div className="board-card">
          <button
            type="button"
            className="board-close"
            aria-label={texts.close}
            onClick={() => contents.current?.close()}
          >
            ×
          </button>
          <Contents page={page} heading={texts.where} id="signpost-board" />
          {!home && (
            <p className="to-start">
              <a href={href(language, '')}>{texts.toStart}</a>
            </p>
          )}
          <nav className="board-languages" aria-label={texts.language}>
            <Languages page={page} />
          </nav>
        </div>
      </dialog>

      {boardOpen && snapshot.board && (
        <Suspense>
          <PictureBoard
            board={snapshot.board}
            place={snapshot.place}
            cast={snapshot.cast}
            stars={snapshot.stars}
            onConfirm={async (id, cast) => {
              const place = snapshot.board?.places.find((candidate) => candidate.id === id);
              const seated = cast.flatMap((one) => snapshot.characters.find((candidate) => candidate.id === one) ?? []);
              const [first] = seated;
              setBoardOpen(false);
              if (!place || !first) return;
              frame.current?.scrollIntoView({ block: 'center' });
              move(place, seated, { by: first.id, text: fillText(texts.arrived, { place: place.name }, language) });
            }}
            onOpen={async (id) => open(id)}
            onClose={() => setBoardOpen(false)}
            t={t}
          />
        </Suspense>
      )}
    </div>
  );
}
