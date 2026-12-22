import { type Board, CAST_MAX, CAST_MIN, type Character, type Place } from '@plauderkiste/shared';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Failure } from '../api.ts';
import type { TextKey, Translate } from '../i18n.tsx';
import { rigOf } from './rigs.ts';
import { PlacePicture } from './Stage.tsx';
import { StarShape } from './Stars.tsx';

type BoardProps = {
  board: Board;
  /** Where the room plays now and who is in it: the board opens with exactly that. */
  place: Place;
  cast: readonly Character[];
  /** The stars the child has to spend. */
  stars: number;
  onConfirm: (backdrop: string, cast: string[]) => Promise<void>;
  /** The child opens a place with stars (section 8.4). */
  onOpen: (backdrop: string) => Promise<void>;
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

type Page = 'where' | 'who';

/** In how many rows the faces stand on a wide screen, so that no row is left with one or two. */
const poolRows = (count: number) => (count <= 7 ? 1 : count <= 14 ? 2 : 3);

/**
 * The picture board behind the signpost (specification section 4.8): two pages, one with the places
 * and one with the characters, and a door that confirms. The two tabs that turn the pages show what
 * is chosen: the place, and the seven chairs with whoever sits on them. Everything is chosen by
 * tapping pictures; the child types nothing here, and nothing is sent to a model. A place that
 * costs stars shows its price, and a tap on it shows what the child can do about it.
 */
export function PictureBoard({ board, place, cast, stars, onConfirm, onOpen, onClose, t }: BoardProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState<Page>('where');
  const [chosen, setChosen] = useState(place.id);
  /** A place that is still shut and that the child tapped. */
  const [wanted, setWanted] = useState<string | null>(null);
  /** The place that was opened a moment ago: its picture hops once. */
  const [fresh, setFresh] = useState<string | null>(null);
  const offerBar = useRef<HTMLDivElement>(null);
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
  const target = board.places.find((candidate) => candidate.id === chosen && candidate.open) ?? place;
  const offer = board.places.find((candidate) => candidate.id === wanted && !candidate.open) ?? null;
  // On a small screen the answer to a tap on a shut place would otherwise appear out of view.
  const offered = offer?.id;
  useEffect(() => {
    if (offered) offerBar.current?.scrollIntoView({ block: 'nearest' });
  }, [offered]);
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

  const open = async (backdrop: string) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      await onOpen(backdrop);
      // The room moves there only through the door: the child may still seat other friends first.
      setChosen(backdrop);
      setWanted(null);
      setFresh(backdrop);
    } catch (failure) {
      // The stars went elsewhere in the meantime, or the place was opened on another device.
      setNote(failure instanceof Failure && failure.status === 409 ? 'board.changed' : 'board.failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="board"
      aria-label={t('board.title')}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="board-card">
        <button type="button" className="board-close" aria-label={t('board.close')} onClick={onClose}>
          ×
        </button>

        {stars > 0 && (
          <p className="shop-purse board-purse">
            <StarShape className="star" />
            <span aria-hidden="true">{stars}</span>
            <span className="visually-hidden">{t('stars.count', { count: stars })}</span>
          </p>
        )}
        <div
          className={`board-tabs${stars > 0 ? ' with-purse' : ''}`}
          role="tablist"
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            const next: Page = page === 'where' ? 'who' : 'where';
            setPage(next);
            document.getElementById(`board-tab-${next}`)?.focus();
          }}
        >
          <button
            type="button"
            role="tab"
            id="board-tab-where"
            className="board-tab"
            aria-selected={page === 'where'}
            aria-controls="board-page"
            tabIndex={page === 'where' ? 0 : -1}
            onClick={() => setPage('where')}
          >
            <PlacePicture art={target.art} className="room mini" />
            <span className="board-tab-text">
              <span className="board-ask">{t('board.where')}</span>
              <span className="board-now">{target.name}</span>
            </span>
          </button>
          <button
            type="button"
            role="tab"
            id="board-tab-who"
            className="board-tab who"
            aria-selected={page === 'who'}
            aria-controls="board-page"
            tabIndex={page === 'who' ? 0 : -1}
            onClick={() => setPage('who')}
          >
            <span className="board-ask">{t('board.who')}</span>
            <span className="board-seats" aria-hidden="true">
              {Array.from({ length: CAST_MAX }, (_, index) => {
                const character = seated[index];
                // The seven chairs stand in a fixed row, so their place in it is a stable key.
                const key = index;
                return (
                  <span
                    key={key}
                    className={`board-seat${character ? ' taken' : index < CAST_MIN ? ' needed' : ''}`}
                    style={character ? ({ '--who': rigOf(character.rig).color } as CSSProperties) : undefined}
                  >
                    <Chair />
                    {character && <Face key={character.id} character={character} />}
                  </span>
                );
              })}
            </span>
            <span className="visually-hidden">
              {t('board.seated', { names: seated.map((character) => character.name).join(', ') })}
            </span>
          </button>
        </div>

        {page === 'where' && (
          <div className="board-page" id="board-page" role="tabpanel" aria-labelledby="board-tab-where">
            <ul className="board-places">
              {board.places.map((candidate) => (
                <li key={candidate.id}>
                  <button
                    type="button"
                    className={`board-place${fresh === candidate.id ? ' is-fresh' : ''}`}
                    data-place={candidate.id}
                    data-open={candidate.open}
                    aria-pressed={candidate.open ? candidate.id === target.id : candidate.id === offer?.id}
                    onClick={() => {
                      if (candidate.open) setChosen(candidate.id);
                      setWanted(candidate.open ? null : candidate.id);
                      setNote(null);
                    }}
                  >
                    <PlacePicture art={candidate.art} className="room mini" />
                    <span className="board-place-name">{candidate.name}</span>
                    {candidate.id === place.id && <span className="board-here">{t('board.here')}</span>}
                    {!candidate.open && (
                      <span className="board-price">
                        <StarShape className="star" />
                        <span aria-hidden="true">{candidate.price}</span>
                        <span className="visually-hidden">
                          {t(candidate.price === 1 ? 'shop.costs.one' : 'shop.costs.many', { price: candidate.price })}
                        </span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <div ref={offerBar} className="board-offer" aria-live="polite">
              {offer && (
                <>
                  <p className="board-offer-name">{offer.name}</p>
                  {stars >= offer.price ? (
                    <button type="button" className="shop-take" disabled={busy} onClick={() => void open(offer.id)}>
                      <span>{t('shop.take')}</span>
                      <span className="shop-cost">
                        <StarShape className="star" />
                        {offer.price}
                      </span>
                    </button>
                  ) : (
                    <p className="shop-say">{t('shop.tooFew')}</p>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {page === 'who' && (
          <div className="board-page" id="board-page" role="tabpanel" aria-labelledby="board-tab-who">
            <ul
              className="board-pool"
              data-rows={poolRows(board.characters.length)}
              style={
                {
                  '--cols': Math.ceil(board.characters.length / poolRows(board.characters.length)),
                } as CSSProperties
              }
            >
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
          </div>
        )}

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
