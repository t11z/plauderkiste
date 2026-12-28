import { EMOJIS, type Emoji, type RoomMessage } from '@plauderkiste/shared';
import type { TextKey, Translate } from '../i18n.tsx';

const EMOJI_NAMES: Record<Emoji, TextKey> = {
  '👍': 'emoji.like',
  '❤️': 'emoji.love',
  '😂': 'emoji.laugh',
  '😮': 'emoji.wow',
  '😢': 'emoji.sad',
};

export const childReaction = (message: RoomMessage): Emoji | null =>
  message.reactions.find((reaction) => reaction.by === 'child')?.emoji ?? null;

type ReactBarProps = {
  className: string;
  /** The child's reaction to this line so far. Pressing it again takes it back. */
  current: Emoji | null;
  onReact: (emoji: Emoji | null) => void;
  t: Translate;
};

/** The five reactions of the product as buttons, for a character's line on stage or in the history. */
export function ReactBar({ className, current, onReact, t }: ReactBarProps) {
  return (
    <span className={className}>
      {EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className="react-button"
          aria-label={t(EMOJI_NAMES[emoji])}
          aria-pressed={current === emoji}
          onClick={() => onReact(current === emoji ? null : emoji)}
        >
          {emoji}
        </button>
      ))}
    </span>
  );
}
