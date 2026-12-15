import { type Board, CAST_MAX, CAST_MIN, type Character, type Place } from '@plauderkiste/shared';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Failure } from '../api.ts';
import type { TextKey, Translate } from '../i18n.tsx';
import { rigOf } from './rigs.ts';
import { PlacePicture } from './Stage.tsx';

type BoardProps = {
  board: Board;
  /** Where the room plays now and who is in it: the board opens with exactly that. */
  place: Place;
  cast: readonly Character[];
  onConfirm: (backdrop: string, cast: string[]) => Promise<void>;
  /** Closed without a choice. */
  onClose: () => void;
  t: Translate;
};

function Face({ character }: { character: Character }) {
  return (
    <svg className="board-face" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <use href={`#face-${character.id}`} width="100" height="100" />
    </svg>
  );
}

/** A small wooden chair. Whoever is seated is drawn in front of its back. */
function Chair() {
  return (
    <svg className="board-chair-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <rect x="20" y="6" width="60" height="46" rx="12" fill="#F2B92E" />
      <rect x="28" y="14" width="44" height="30" rx="8" fill="#FFD24A" />
      <rect x="22" y="50" width="8" height="46" rx="4" fill="#C98F1F" />
      <rect x="70" y="50" width="8" height="46" rx="4" fill="#C98F1F" />
      <rect x="12" y="60" width="76" height="14" rx="7" fill="#F2B92E" />
      <rect x="12" y="60" width="76" height="6" rx="3" fill="#FFD24A" />
    </svg>
  );
}

function Door() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M10,44 V9 a5,5 0 0 1 5,-5 h18 a5,5 0 0 1 5,5 V44 Z" fill="#1E2452" />
      <path d="M15,44 V11 a2,2 0 0 1 2,-2 h14 a2,2 0 0 1 2,2 V44 Z" fill="#FFF8EC" />
      <circle cx="28.500" cy="27" r="2.600" fill="#1E2452" />
      <rect x="4" y="42" width="40" height="4" rx="2" fill="#1E2452" />
    </svg>
  );
}

/**
 * The picture board behind the signpost (specification section 4.8): the places in one row, the
 * characters and their chairs in the other, and a door that confirms. Everything is chosen by
 * tapping pictures; the child types nothing here, and nothing is sent to a model.
 */
export function PictureBoard({ board, place, cast, onConfirm, onClose, t }: BoardProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState(place.id);
  const [picked, setPicked] = useState<string[]>(() => cast.map((character) => character.id));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<TextKey | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    return () => element.close();
  }, []);

  // The parents may exclude a character while the board is open: it leaves its chair at once.
  const seated = picked.flatMap((id) => board.characters.find((character) => character.id === id) ?? []);
  const isSeated = (id: string) => seated.some((character) => character.id === id);
  const target = board.places.find((candidate) => candidate.id === chosen && candidate.price === 0) ?? place;
  const full = seated.length >= CAST_MAX;
  const enough = seated.length >= CAST_MIN;

  const toggle = (id: string) => {
    setNote(null);
    setPicked((current) => {
      const present = current.filter((candidate) => board.characters.some((character) => character.id === candidate));
      if (present.includes(id)) return present.filter((candidate) => candidate !== id);
      return present.length >= CAST_MAX ? present : [...present, id];
    });
  };

  const confirm = async () => {
    if (!enough || busy) return;
    setBusy(true);
    setNote(null);
    try {
      await onConfirm(
        target.id,
        seated.map((character) => character.id),
      );
    } catch (failure) {
      setNote(failure instanceof Failure && failure.code === 'not_on_offer' ? 'board.changed' : 'board.failed');
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="board"
      aria-labelledby="board-where"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="board-card">
        <button type="button" className="board-close" aria-label={t('board.close')} onClick={onClose}>
          ×
        </button>

        <h2 id="board-where">{t('board.where')}</h2>
        <ul className="board-places">
          {board.places.map((candidate) => (
            <li key={candidate.id}>
              <button
                type="button"
                className="board-place"
                aria-pressed={candidate.id === target.id}
                disabled={candidate.price > 0}
                onClick={() => {
                  setChosen(candidate.id);
                  setNote(null);
                }}
              >
                <PlacePicture art={candidate.art} className="room mini" />
                <span className="board-place-name">{candidate.name}</span>
                {candidate.id === place.id && <span className="board-here">{t('board.here')}</span>}
                {candidate.price > 0 && (
                  <span className="board-price">{t('board.price', { price: String(candidate.price) })}</span>
                )}
              </button>
            </li>
          ))}
        </ul>

        <h2 id="board-who">{t('board.who')}</h2>
        <ol className="board-chairs" aria-labelledby="board-who">
          {Array.from({ length: CAST_MAX }, (_, index) => {
            const character = seated[index];
            // The seven chairs stand in a fixed row, so their place in it is a stable key.
            const key = index;
            return character ? (
              <li key={key}>
                <button
                  type="button"
                  className="board-chair taken"
                  style={{ '--who': rigOf(character.rig).color } as CSSProperties}
                  aria-label={t('board.unseat', { name: character.name })}
                  onClick={() => toggle(character.id)}
                >
                  <Chair />
                  <Face character={character} />
                  <span className="board-name">{character.name}</span>
                </button>
              </li>
            ) : (
              <li key={key} className={`board-chair${index < CAST_MIN ? ' needed' : ''}`}>
                <Chair />
                <span className="visually-hidden">{t('board.emptyChair')}</span>
              </li>
            );
          })}
        </ol>

        <ul className="board-pool">
          {board.characters.map((character) => {
            const on = isSeated(character.id);
            return (
              <li key={character.id}>
                <button
                  type="button"
                  className="board-person"
                  style={{ '--who': rigOf(character.rig).color } as CSSProperties}
                  aria-pressed={on}
                  aria-label={t(on ? 'board.unseat' : 'board.seat', { name: character.name, role: character.role })}
                  disabled={!on && full}
                  onClick={() => toggle(character.id)}
                >
                  <Face character={character} />
                  <span className="board-name">{character.name}</span>
                  <span className="board-role">{character.role}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="board-foot">
          <p className="board-note" role="status">
            {note ? t(note) : !enough ? t('board.few') : full ? t('board.full') : ''}
          </p>
          <button type="button" className="board-go" disabled={!enough || busy} onClick={() => void confirm()}>
            <Door />
            <span>{t('board.go')}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
