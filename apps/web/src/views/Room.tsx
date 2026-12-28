import '@fontsource/stardos-stencil/700.css';
import '../room/room.css';
import type { Emoji, TypingSums } from '@plauderkiste/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui.tsx';
import { translator, useI18n } from '../i18n.tsx';
import { PictureBoard } from '../room/Board.tsx';
import { Composer } from '../room/Composer.tsx';
import { HelpCard } from '../room/HelpCard.tsx';
import { History } from '../room/History.tsx';
import { hasPlaceArt } from '../room/places.ts';
import { useReader } from '../room/readAloud.ts';
import { StarShop } from '../room/Shop.tsx';
import { afterDusk, type Figures, pulse, Stage, timeOfDay } from '../room/Stage.tsx';
import { StarBurst } from '../room/Stars.tsx';
import { type Cue, RoomSound, soundWanted } from '../room/sound.ts';
import { type Gesture, useRoom } from '../room/useRoom.ts';
import { useVisibleArea } from '../room/visibleArea.ts';
import { WallNotes } from '../room/WallNotes.tsx';

/** How long a gesture's class stays on a character. */
const GESTURES: Record<Gesture, number> = { wave: 1700, hop: 950, nod: 520, giggle: 900, cheer: 1900 };

/** Everyone listens for this long after the last keystroke. */
const LISTENING = 1500;

export function RoomView({ childId, onLeave }: { childId: string; onLeave: () => void }) {
  const { language: deviceLanguage } = useI18n();
  const figures = useRef<Figures>(new Map()).current;
  const view = useRef<HTMLElement>(null);
  useVisibleArea(view);
  const onCue = useCallback(
    (id: string, gesture: Gesture) => pulse(figures, id, gesture, GESTURES[gesture]),
    [figures],
  );
  // The sound of this room lives as long as the room is on the page.
  const soundRef = useRef<RoomSound | null>(null);
  const [soundOn, setSoundOn] = useState(soundWanted);
  const onSound = useCallback((cue: Cue) => soundRef.current?.cue(cue), []);
  useEffect(() => {
    const engine = new RoomSound();
    soundRef.current = engine;
    // A browser plays nothing before the page was touched. The tap that led into the room counts, so
    // the greeting can be heard. After a reload there was none: then the first key or tap wakes the sound.
    const wake = () => engine.unlock();
    wake();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      engine.close();
      if (soundRef.current === engine) soundRef.current = null;
    };
  }, []);
  const toggleSound = useCallback(() => {
    soundRef.current?.setEnabled(!soundOn);
    setSoundOn(!soundOn);
  }, [soundOn]);

  const { state, say, typing, react, board, move, shop, buy, use, leave, reopen } = useRoom(childId, {
    onGone: onLeave,
    onCue,
    onSound,
  });
  const { snapshot, status } = state;

  const [picked, setPicked] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const [hour, setHour] = useState(() => new Date().getHours());
  const tod = timeOfDay(hour);
  const dusk = afterDusk(hour) ? '' : undefined;

  // The window in the room shows the time of day outside.
  useEffect(() => {
    const timer = window.setInterval(() => setHour(new Date().getHours()), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const quiet = useRef(0);
  useEffect(() => () => window.clearTimeout(quiet.current), []);
  const onKey = useCallback(
    (hasText: boolean) => {
      typing(hasText);
      window.clearTimeout(quiet.current);
      setListening(hasText);
      if (hasText) quiet.current = window.setTimeout(() => setListening(false), LISTENING);
    },
    [typing],
  );

  // Whoever is addressed has to be in the room still: the child may have sent it travelling since.
  const to = snapshot?.cast.find((character) => character.id === picked) ?? null;
  const toId = to?.id ?? null;
  const onSend = useCallback(
    async (text: string, typing: TypingSums) => {
      await say(text, toId, typing);
      // The addressee holds for one message; the next one is for everybody again.
      setPicked(null);
      setListening(false);
    },
    [say, toId],
  );

  const canChoose = status === 'live' && snapshot?.board != null;
  // The board closes by itself when the room is no longer this device's to change.
  useEffect(() => {
    if (!canChoose) setBoardOpen(false);
  }, [canChoose]);

  const openBoard = useCallback(() => {
    setHistoryOpen(false);
    setBoardOpen(true);
    board(true);
  }, [board]);

  const closeBoard = useCallback(() => {
    setBoardOpen(false);
    board(false);
    setFocusSignal((count) => count + 1);
  }, [board]);

  const onMove = useCallback(
    async (backdrop: string, cast: string[]) => {
      await move(backdrop, cast);
      setBoardOpen(false);
      setFocusSignal((count) => count + 1);
    },
    [move],
  );

  // The way into the star shop appears with the first star and stays once the child owns something.
  const canShop = status === 'live' && snapshot != null && (snapshot.stars > 0 || snapshot.shop.owned.length > 0);
  useEffect(() => {
    if (!canShop) setShopOpen(false);
  }, [canShop]);

  const openShop = useCallback(() => {
    setHistoryOpen(false);
    setShopOpen(true);
    shop(true);
  }, [shop]);

  const closeShop = useCallback(() => {
    setShopOpen(false);
    shop(false);
    setFocusSignal((count) => count + 1);
  }, [shop]);

  const onPick = useCallback((id: string) => {
    setPicked((current) => (current === id ? null : id));
    setFocusSignal((count) => count + 1);
  }, []);

  const onReact = useCallback((messageId: string, emoji: Emoji | null) => react(messageId, emoji), [react]);

  const onBuy = useCallback(
    async (thing: string) => {
      await buy('thing', thing);
      soundRef.current?.cue({ kind: 'bought' });
    },
    [buy],
  );

  const onOpenPlace = useCallback(
    async (backdrop: string) => {
      await buy('place', backdrop);
      soundRef.current?.cue({ kind: 'bought' });
    },
    [buy],
  );

  // The room speaks the child's language as far as the interface knows it already.
  const roomLanguage = snapshot?.language ?? deviceLanguage;
  const t = translator(roomLanguage);
  // The characters speak the play language, so that is the language a bubble is read aloud in.
  const reader = useReader(roomLanguage, status === 'live' && snapshot?.readAloud === true);
  // The voice that reads has the room to itself: a babble that is still running stops.
  const reading = reader?.reading ?? null;
  useEffect(() => {
    if (reading) soundRef.current?.cue({ kind: 'hush' });
  }, [reading]);

  if (!snapshot) {
    return (
      <main ref={view} className="room-view" data-tod={tod} data-dusk={dusk} aria-busy="true">
        <div className="stage-frame">
          <div className="stage" />
        </div>
      </main>
    );
  }

  const live = status === 'live';
  const lastLine = state.messages.findLast((message) => message.author !== 'child');
  const lastSpeaker = snapshot.characters.find((character) => character.id === lastLine?.author);
  const placeLook = hasPlaceArt(snapshot.place.art) ? snapshot.place.art : 'box-room';

  return (
    <main ref={view} className="room-view" data-tod={tod} data-dusk={dusk} data-place={placeLook} lang={roomLanguage}>
      <div className="stage-frame">
        <Stage
          state={state}
          picked={picked}
          typing={listening}
          figures={figures}
          onPick={onPick}
          onReact={onReact}
          onSignpost={openBoard}
          reader={reader}
          t={t}
        >
          <WallNotes>
            {snapshot.helpline && <HelpCard card={snapshot.helpline} t={t} />}
            {live && state.phase === 'resting' && (
              <p className="room-chip" role="status">
                {t('room.resting')}
              </p>
            )}
            {status === 'connecting' && (
              <p className="room-chip" role="status">
                {t('room.reconnecting')}
              </p>
            )}
            {status === 'night' && (
              <p className="room-chip" role="status">
                {t(snapshot.asleep === 'budget' ? 'room.pause' : 'room.night')}
              </p>
            )}
          </WallNotes>
          {state.starBurst && <StarBurst key={state.starBurst.id} earned={state.starBurst.earned} t={t} />}
          <History
            open={historyOpen}
            messages={state.messages}
            characters={snapshot.characters}
            child={snapshot.child}
            language={roomLanguage}
            onClose={() => {
              setHistoryOpen(false);
              setFocusSignal((count) => count + 1);
            }}
            onReact={onReact}
            t={t}
          />
          {(status === 'moved' || status === 'asleep') && (
            <div className="room-notice" role="alertdialog" aria-labelledby="room-notice-text">
              <div className="room-notice-card">
                <p id="room-notice-text">{t(status === 'moved' ? 'room.moved' : 'room.asleep')}</p>
                <div className="room-notice-actions">
                  <Button look="primary" onClick={reopen}>
                    {t(status === 'moved' ? 'room.playHere' : 'room.wake')}
                  </Button>
                  <Button onClick={onLeave}>{t('room.leave')}</Button>
                </div>
              </div>
            </div>
          )}
        </Stage>
      </div>
      {boardOpen && canChoose && snapshot.board && (
        <PictureBoard
          board={snapshot.board}
          place={snapshot.place}
          cast={snapshot.cast}
          stars={snapshot.stars}
          onConfirm={onMove}
          onOpen={onOpenPlace}
          onClose={closeBoard}
          t={t}
        />
      )}
      {shopOpen && canShop && (
        <StarShop
          shop={snapshot.shop}
          stars={snapshot.stars}
          cast={snapshot.cast}
          characters={snapshot.characters}
          onBuy={onBuy}
          onUse={use}
          onClose={closeShop}
          t={t}
        />
      )}
      {/* Screen readers hear each new line once, whether or not the history is open. */}
      <p className="visually-hidden" role="status">
        {lastLine && lastSpeaker ? t('app.pair', { label: lastSpeaker.name, value: lastLine.text }) : ''}
      </p>
      <Composer
        child={snapshot.child}
        // The counter moves on when the new stars have dropped out of the room.
        stars={snapshot.stars - (state.starBurst?.earned ?? 0)}
        onShop={canShop ? openShop : null}
        to={to}
        ready={live}
        locked={status === 'night'}
        historyOpen={historyOpen}
        focusSignal={focusSignal}
        onSend={onSend}
        onKey={onKey}
        onClearTo={() => setPicked(null)}
        onToggleHistory={() => setHistoryOpen((open) => !open)}
        sound={soundOn}
        onToggleSound={toggleSound}
        onLeave={() => void leave()}
        t={t}
      />
    </main>
  );
}
