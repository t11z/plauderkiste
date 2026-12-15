import type { Character, Child, Emoji, RoomMessage } from '@plauderkiste/shared';
import { type CSSProperties, useEffect, useMemo, useRef } from 'react';
import { AvatarPicture } from '../components/Avatar.tsx';
import type { Translate } from '../i18n.tsx';
import { childReaction, ReactBar } from './reactions.tsx';
import { rigOf } from './rigs.ts';

const dayOf = (at: number) => {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

type Entry = { kind: 'day'; day: number } | { kind: 'message'; message: RoomMessage };

type HistoryProps = {
  open: boolean;
  messages: RoomMessage[];
  /** Every character the room knows: whoever has left it keeps name and face in what it said. */
  characters: Character[];
  child: Child;
  /** Language tag for writing dates. */
  language: string;
  onClose: () => void;
  onReact: (messageId: string, emoji: Emoji | null) => void;
  t: Translate;
};

/**
 * Everything that was said, to read back: the child's own lines and those of the characters, by day.
 * It lies over the right side of the room and holds only what was really shown on stage.
 */
export function History({ open, messages, characters, child, language, onClose, onReact, t }: HistoryProps) {
  const list = useRef<HTMLOListElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  const entries = useMemo(() => {
    const result: Entry[] = [];
    let day = Number.NaN;
    for (const message of messages) {
      const next = dayOf(message.at);
      if (next !== day) {
        day = next;
        result.push({ kind: 'day', day });
      }
      result.push({ kind: 'message', message });
    }
    return result;
  }, [messages]);

  const count = messages.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new entry is the reason to scroll
  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, count]);

  useEffect(() => {
    if (open) close.current?.focus();
  }, [open]);

  const today = dayOf(Date.now());
  const dayName = (day: number) => {
    const ago = Math.round((today - day) / 86_400_000);
    if (ago === 0) return t('room.today');
    if (ago === 1) return t('room.yesterday');
    return new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(day);
  };

  return (
    <aside
      id="room-history"
      className={`history${open ? ' open' : ''}`}
      aria-label={t('room.history')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <h2>
        {t('room.history')}
        <button
          ref={close}
          type="button"
          className="history-close"
          aria-label={t('room.historyClose')}
          onClick={onClose}
        >
          ×
        </button>
      </h2>
      <ol ref={list}>
        {entries.length === 0 && <li className="empty">{t('room.historyEmpty')}</li>}
        {entries.map((entry) => {
          if (entry.kind === 'day') {
            return (
              <li key={`day-${entry.day}`} className="day">
                {dayName(entry.day)}
              </li>
            );
          }
          const { message } = entry;
          const others = message.reactions.filter((reaction) => reaction.by !== 'child');
          if (message.author === 'child') {
            return (
              <li key={message.id} className="me">
                <span className="portrait">
                  <AvatarPicture avatar={child.avatar} size={44} />
                </span>
                <div className="msg">
                  <span className="who visually-hidden">{t('room.you')}</span>
                  {message.text}
                  {others.length > 0 && <span className="reacts">{others.map((reaction) => reaction.emoji)}</span>}
                </div>
              </li>
            );
          }
          const character = characters.find((candidate) => candidate.id === message.author);
          const rig = rigOf(character?.rig ?? '');
          const mine = childReaction(message);
          return (
            <li key={message.id} style={{ '--who': rig.color } as CSSProperties}>
              <span className="portrait">
                {character && (
                  <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                    <use href={`#face-${character.id}`} width="100" height="100" />
                  </svg>
                )}
              </span>
              <div className="msg">
                <span className="who">{character?.name ?? message.author}</span>
                {message.text}
                {character && (
                  <ReactBar
                    className="react-row"
                    current={mine}
                    onReact={(emoji) => onReact(message.id, emoji)}
                    t={t}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
