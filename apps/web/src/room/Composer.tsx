import { type Character, type Child, MESSAGE_MAX_LENGTH, TypingMeter, type TypingSums } from '@plauderkiste/shared';
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Failure } from '../api.ts';
import { AvatarPicture } from '../components/Avatar.tsx';
import type { TextKey, Translate } from '../i18n.tsx';
import { rigOf } from './rigs.ts';
import { StarCount } from './Stars.tsx';

/**
 * Every character is meant to be typed. These kinds of input would put text into the box that
 * nobody typed: pasting, dropping, and replacements by spell checkers or suggestion bars.
 * Composed input (accents through dead keys, input methods) is none of them and keeps working.
 */
const NOT_TYPED = new Set(['insertFromPaste', 'insertFromDrop', 'insertFromYank', 'insertReplacementText']);

type ComposerProps = {
  child: Child;
  /** The stars the child has to spend. */
  stars: number;
  /** Opens the star shop. Null as long as the child has no star and owns nothing: then there is no way in to show. */
  onShop: (() => void) | null;
  /** The character the next message is meant for. */
  to: Character | null;
  /** False while the room cannot take messages: no connection, another device, everyone asleep. */
  ready: boolean;
  /** Today's time is used up: the box takes no text until the room is awake again. */
  locked: boolean;
  historyOpen: boolean;
  /** Changes whenever the box should get the keyboard back, for example after a character was clicked. */
  focusSignal: number;
  /** typing: what was measured while the text was written. Sums, and never which key came when. */
  onSend: (text: string, typing: TypingSums) => Promise<void>;
  onKey: (hasText: boolean) => void;
  onClearTo: () => void;
  onToggleHistory: () => void;
  /** Whether this device plays the sounds of the room. */
  sound: boolean;
  onToggleSound: () => void;
  onLeave: () => void;
  t: Translate;
};

export function Composer({
  child,
  stars,
  onShop,
  to,
  ready,
  locked,
  historyOpen,
  focusSignal,
  onSend,
  onKey,
  onClearTo,
  onToggleHistory,
  sound,
  onToggleSound,
  onLeave,
  t,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<TextKey | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // The typing measurement (specification section 9). It sums up while the child writes, shows
  // nothing, and what it holds goes along with the message and is then forgotten.
  const meter = useRef<TypingMeter | null>(null);
  meter.current ??= new TypingMeter();

  useEffect(() => {
    const field = box.current;
    if (!field) return;
    const refuse = (event: InputEvent) => {
      if (NOT_TYPED.has(event.inputType)) event.preventDefault();
    };
    // The key says which key and when, the text that follows says which character it became.
    const measure = (event: Event) => {
      const input = event as InputEvent;
      meter.current?.inserted(input.inputType.startsWith('insert') ? input.data : null);
    };
    field.addEventListener('beforeinput', refuse);
    field.addEventListener('input', measure);
    return () => {
      field.removeEventListener('beforeinput', refuse);
      field.removeEventListener('input', measure);
    };
  }, []);

  // The box grows with the text, up to the height the stylesheet allows.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the text is what changes the height
  useLayoutEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 6}px`;
  }, [text]);

  // A beginner should not have to find the box with the mouse first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the signal is the request to focus
  useEffect(() => {
    if (ready) box.current?.focus();
  }, [ready, focusSignal]);

  const submit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || busy || !ready) return;
    setBusy(true);
    setNote(null);
    try {
      await onSend(clean, meter.current?.sums() ?? { strokes: 0, deleted: 0, activeMs: 0, soft: 0, keys: [] });
      // Only a message that went out starts the count anew: a second try sends the same sums, grown.
      meter.current?.reset();
      setText('');
    } catch (failure) {
      // The text stays in the box: what was typed with effort is not lost to a hiccup.
      setNote(failure instanceof Failure && failure.code === 'rate_limited' ? 'room.slow' : 'room.failed');
    } finally {
      setBusy(false);
      box.current?.focus();
    }
  };

  const refuse = (event: { preventDefault: () => void }) => event.preventDefault();

  return (
    <form className="composer" autoComplete="off" onSubmit={submit}>
      <button type="button" className="btn-icon" onClick={onLeave}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" fill="none" stroke="#1E2452" strokeWidth="2" />
          <path d="M3.5 21h17" stroke="#1E2452" strokeWidth="2" strokeLinecap="round" />
          <circle cx="14.5" cy="12.5" r="1.4" fill="#1E2452" />
        </svg>
        <span>{t('room.leave')}</span>
      </button>
      {onShop ? (
        // The child's own picture with its stars is the way into the star shop and the album.
        <button
          type="button"
          className="me me-door"
          aria-label={t('shop.open', { count: Math.max(stars, 0) })}
          aria-haspopup="dialog"
          onClick={onShop}
        >
          <span className="me-avatar" aria-hidden="true">
            <AvatarPicture avatar={child.avatar} size={56} />
          </span>
          <StarCount count={stars} always t={t} />
        </button>
      ) : (
        <div className="me">
          <span className="me-avatar" aria-hidden="true">
            <AvatarPicture avatar={child.avatar} size={56} />
          </span>
          <StarCount count={stars} t={t} />
        </div>
      )}
      <div className="composer-box">
        {note && (
          <p className="composer-note" role="alert">
            {t(note)}
          </p>
        )}
        {to && (
          <button
            type="button"
            className="to-chip"
            style={{ '--who': rigOf(to.rig).color } as CSSProperties}
            aria-label={t('room.toClear', { name: to.name })}
            onClick={onClearTo}
          >
            {t('room.to', { name: to.name })}
            <span aria-hidden="true">×</span>
          </button>
        )}
        <label className="visually-hidden" htmlFor="room-say">
          {t('room.say')}
        </label>
        <textarea
          id="room-say"
          ref={box}
          rows={1}
          value={text}
          maxLength={MESSAGE_MAX_LENGTH}
          placeholder={locked ? '' : to ? t('room.placeholderTo', { name: to.name }) : t('room.placeholder')}
          readOnly={busy}
          disabled={locked}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          enterKeyHint="send"
          onChange={(event) => {
            const value = event.target.value.replace(/[\r\n]+/g, ' ');
            setText(value);
            setNote(null);
            onKey(value.length > 0);
          }}
          onKeyDown={(event) => {
            // While a character is being composed, Enter belongs to the input method.
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              void submit(event);
              return;
            }
            meter.current?.keyDown({
              code: event.code,
              key: event.key,
              repeat: event.repeat,
              // AltGr reports Ctrl and Alt on some systems and types characters such as @ and €.
              shortcut: (event.ctrlKey || event.metaKey) && !event.getModifierState('AltGraph'),
              at: event.timeStamp,
            });
          }}
          onPaste={refuse}
          onDrop={refuse}
          onDragOver={refuse}
        />
      </div>
      <button type="submit" className="btn-send" aria-label={t('room.send')} disabled={!ready}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M3.5 11.2 19.8 4.2c.7-.3 1.4.4 1.1 1.1L13.9 21.6c-.3.8-1.4.7-1.6-.1l-1.7-6.1-6.1-1.7c-.8-.2-.9-1.3-.1-1.6z"
            fill="#1E2452"
          />
          <path d="M10.8 15.2l4.4-4.4" stroke="#FFD24A" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      <button
        type="button"
        className="btn-icon"
        aria-expanded={historyOpen}
        aria-controls="room-history"
        onClick={onToggleHistory}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z"
            fill="none"
            stroke="#1E2452"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M9 9h6M9 13h6" stroke="#1E2452" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span>{t('room.history')}</span>
      </button>
      <button
        type="button"
        className="btn-icon btn-sound"
        aria-label={t('room.sound')}
        aria-pressed={sound}
        onClick={onToggleSound}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 9.5h3.2L12 5.600v12.800L7.200 14.500H4z" fill="#1E2452" />
          {sound ? (
            <path
              d="M15.200 9.200a4 4 0 0 1 0 5.600M17.800 6.600a7.600 7.600 0 0 1 0 10.800"
              fill="none"
              stroke="#1E2452"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ) : (
            <path d="M15.500 9.500l5 5M20.500 9.500l-5 5" stroke="#1E2452" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
      </button>
    </form>
  );
}
