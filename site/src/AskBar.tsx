import type { Character } from '@plauderkiste/shared';
import { type CSSProperties, type FormEvent, useState } from 'react';
import { rigOf } from '../../apps/web/src/room/rigs.ts';
import type { Entry, Line, PageData } from './guide.ts';
import { href } from './links.ts';

type AskBarProps = {
  page: PageData;
  onAsk: (question: string) => void;
  onKey: (hasText: boolean) => void;
  onContents: () => void;
  sound: boolean;
  onToggleSound: () => void;
  reply: { line: Line; found: Entry[] } | null;
  speaker: Character | null;
  /** The room is out of view, so what the character says stands here as well. */
  spoken: boolean;
  onDismiss: () => void;
};

/** The box to write in, where the room has it. In the guide it takes questions. */
export function AskBar({
  page,
  onAsk,
  onKey,
  onContents,
  sound,
  onToggleSound,
  reply,
  speaker,
  spoken,
  onDismiss,
}: AskBarProps) {
  const { language, texts } = page;
  const [text, setText] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const question = text.trim();
    if (!question) return;
    onAsk(question);
    setText('');
  };

  const shown = reply && (reply.found.length > 0 || spoken);

  return (
    <div className="ask needs-js">
      <div className="ask-reply" aria-live="polite">
        {shown && (
          <div className="ask-card">
            <button type="button" className="board-close" aria-label={texts.close} onClick={onDismiss}>
              ×
            </button>
            {speaker && (
              <p
                className={spoken ? 'ask-line' : 'visually-hidden'}
                style={{ '--speaker': rigOf(speaker.rig).color } as CSSProperties}
              >
                <svg className="face" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                  <use href={`#face-${speaker.id}`} width="100" height="100" />
                </svg>
                <span>
                  <b>{speaker.name}</b> {reply.line.text}
                </span>
              </p>
            )}
            {reply.found.length > 0 && (
              <ul>
                {reply.found.map(({ slug, id, title, chapter }) => (
                  <li key={`${slug}#${id}`}>
                    <a href={href(language, slug, id)} onClick={onDismiss}>
                      <b>{title}</b>
                      <span>{chapter}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <form className="composer" autoComplete="off" onSubmit={submit}>
        {/* On the first page there is no way back to it. */}
        {page.slug !== '' && (
          <a className="btn-icon" href={href(language, '')} aria-label={texts.firstPage}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" fill="none" stroke="#1E2452" strokeWidth="2" />
              <path d="M3.5 21h17" stroke="#1E2452" strokeWidth="2" strokeLinecap="round" />
              <circle cx="14.5" cy="12.5" r="1.4" fill="#1E2452" />
            </svg>
            <span>{texts.firstPage}</span>
          </a>
        )}
        <div className="composer-box">
          <label className="visually-hidden" htmlFor="ask">
            {texts.question}
          </label>
          <input
            id="ask"
            type="text"
            value={text}
            maxLength={200}
            placeholder={texts.placeholder}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(event) => {
              setText(event.target.value);
              onKey(event.target.value.length > 0);
            }}
          />
        </div>
        <button type="submit" className="btn-send" aria-label={texts.ask}>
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
          aria-haspopup="dialog"
          aria-label={texts.chapters}
          onClick={onContents}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 2.5v19" stroke="#1E2452" strokeWidth="2.2" strokeLinecap="round" />
            <path
              d="M5 4.500h11l3 2.700-3 2.700H5zM19 11.500H8l-3 2.500 3 2.500h11z"
              fill="#FFD24A"
              stroke="#1E2452"
              strokeWidth="1.800"
              strokeLinejoin="round"
            />
          </svg>
          <span>{texts.chapters}</span>
        </button>
        <button
          type="button"
          className="btn-icon btn-sound"
          aria-label={texts.sound}
          aria-pressed={sound}
          onClick={onToggleSound}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M4 9.500h3.200L12 5.600v12.800L7.200 14.500H4z" fill="#1E2452" />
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
    </div>
  );
}
