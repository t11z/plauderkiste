import '@fontsource/stardos-stencil/700.css';
import '../room/room.css';
import type { Emoji } from '@plauderkiste/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui.tsx';
import { isUiLanguage, translator, useI18n } from '../i18n.tsx';
import { Composer } from '../room/Composer.tsx';
import { History } from '../room/History.tsx';
import { type Figures, pulse, Stage, timeOfDay } from '../room/Stage.tsx';
import { type Gesture, useRoom } from '../room/useRoom.ts';

/** How long a gesture's class stays on a character. */
const GESTURES: Record<Gesture, number> = { wave: 1700, hop: 950, nod: 520, giggle: 900 };

/** Everyone listens for this long after the last keystroke. */
const LISTENING = 1500;

export function RoomView({ childId, onLeave }: { childId: string; onLeave: () => void }) {
  const { language: deviceLanguage } = useI18n();
  const figures = useRef<Figures>(new Map()).current;
  const onCue = useCallback(
    (id: string, gesture: Gesture) => pulse(figures, id, gesture, GESTURES[gesture]),
    [figures],
  );
  const { state, say, typing, react, leave, reopen } = useRoom(childId, { onGone: onLeave, onCue });
  const { snapshot, status } = state;

  const [picked, setPicked] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  const [tod, setTod] = useState(() => timeOfDay(new Date().getHours()));

  // The window in the room shows the time of day outside.
  useEffect(() => {
    const timer = window.setInterval(() => setTod(timeOfDay(new Date().getHours())), 5 * 60_000);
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

  const onSend = useCallback(
    async (text: string) => {
      await say(text, picked);
      // The addressee holds for one message; the next one is for everybody again.
      setPicked(null);
      setListening(false);
    },
    [say, picked],
  );

  const onPick = useCallback((id: string) => {
    setPicked((current) => (current === id ? null : id));
    setFocusSignal((count) => count + 1);
  }, []);

  const onReact = useCallback((messageId: string, emoji: Emoji | null) => react(messageId, emoji), [react]);

  // The room speaks the child's language as far as the interface knows it already.
  const roomLanguage = snapshot && isUiLanguage(snapshot.language) ? snapshot.language : deviceLanguage;
  const t = translator(roomLanguage);

  if (!snapshot) {
    return (
      <main className="room-view" data-tod={tod} aria-busy="true">
        <div className="stage-frame">
          <div className="stage" />
        </div>
      </main>
    );
  }

  const live = status === 'live';
  const to = snapshot.cast.find((character) => character.id === picked) ?? null;
  const lastLine = state.messages.findLast((message) => message.author !== 'child');
  const lastSpeaker = snapshot.cast.find((character) => character.id === lastLine?.author);

  return (
    <main className="room-view" data-tod={tod} lang={roomLanguage}>
      <div className="stage-frame">
        <Stage
          state={state}
          picked={picked}
          typing={listening}
          figures={figures}
          onPick={onPick}
          onReact={onReact}
          t={t}
        >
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
          <History
            open={historyOpen}
            messages={state.messages}
            cast={snapshot.cast}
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
      {/* Screen readers hear each new line once, whether or not the history is open. */}
      <p className="visually-hidden" role="status">
        {lastLine && lastSpeaker ? `${lastSpeaker.name}: ${lastLine.text}` : ''}
      </p>
      <Composer
        child={snapshot.child}
        to={to}
        ready={live}
        historyOpen={historyOpen}
        focusSignal={focusSignal}
        onSend={onSend}
        onKey={onKey}
        onClearTo={() => setPicked(null)}
        onToggleHistory={() => setHistoryOpen((open) => !open)}
        onLeave={() => void leave()}
        t={t}
      />
    </main>
  );
}
