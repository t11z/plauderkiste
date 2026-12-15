import { type Character, IN_THE_ROOM, type Shop, type Thing, type ThingKind } from '@plauderkiste/shared';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Failure } from '../api.ts';
import type { TextKey, Translate } from '../i18n.tsx';
import { rigOf } from './rigs.ts';
import { StarShape } from './Stars.tsx';
import { thingArt, thingBox } from './things.ts';

type ShopProps = {
  shop: Shop;
  /** The stars the child has to spend. */
  stars: number;
  /** Who is in the room: they can be given something to wear. */
  cast: readonly Character[];
  /** Every character there is, for the face of a wearer who is somewhere else right now. */
  characters: readonly Character[];
  onBuy: (thing: string) => Promise<void>;
  /** by: "room" puts a decoration out, a character's identifier puts an accessory on, null puts either away. */
  onUse: (thing: string, by: string | null) => Promise<void>;
  onClose: () => void;
  t: Translate;
};

/** One thing by itself. The markup is a file of this repository, as with every drawing of the room. */
function ThingPicture({ thing, className }: { thing: Thing; className: string }) {
  return (
    <svg
      className={className}
      viewBox={thingBox(thing)}
      aria-hidden="true"
      focusable="false"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: static artwork from the bundle, as on the stage
      dangerouslySetInnerHTML={{ __html: thingArt(thing.id) }}
    />
  );
}

function Face({ character, className }: { character: Character; className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <use href={`#face-${character.id}`} width="100" height="100" />
    </svg>
  );
}

const SHELVES: readonly { kind: ThingKind; title: TextKey }[] = [
  { kind: 'decoration', title: 'shop.room' },
  { kind: 'accessory', title: 'shop.friends' },
  { kind: 'sticker', title: 'shop.album' },
];

/**
 * The star shop with the sticker album (specification section 8.4): three shelves of pictures, one
 * of them in view. The child taps a picture and sees below what can be done with it. Nothing is
 * typed here, nothing is sent to a model, and a thing that was taken is never taken back.
 */
export function StarShop({ shop, stars, cast, characters, onBuy, onUse, onClose, t }: ShopProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shelf, setShelf] = useState<ThingKind>('decoration');
  const [picked, setPicked] = useState<string | null>(null);
  /** What was taken a moment ago: its picture hops once. */
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<TextKey | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    return () => element.close();
  }, []);

  const owned = (thing: Thing) => shop.owned.includes(thing.id);
  const wearerOf = (thing: Thing) => characters.find((character) => shop.worn[character.id] === thing.id) ?? null;
  const inUse = (thing: Thing) => shop.placed.includes(thing.id) || wearerOf(thing) !== null;
  const thing = shop.things.find((candidate) => candidate.id === picked) ?? null;

  const act = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      await task();
    } catch (failure) {
      // The room said no: the stars are spent elsewhere by now, or the thing went another way on another device.
      setNote(failure instanceof Failure && failure.status === 409 ? 'shop.changed' : 'shop.failed');
    } finally {
      setBusy(false);
    }
  };

  const take = (wanted: Thing) =>
    act(async () => {
      await onBuy(wanted.id);
      setFresh(wanted.id);
    });

  const counter = (chosen: Thing) => {
    if (!owned(chosen)) {
      return stars >= chosen.price ? (
        <button type="button" className="shop-take" disabled={busy} onClick={() => void take(chosen)}>
          <span>{t('shop.take')}</span>
          <span className="shop-cost">
            <StarShape className="star" />
            {chosen.price}
          </span>
        </button>
      ) : (
        <p className="shop-say">{t('shop.tooFew')}</p>
      );
    }
    if (chosen.kind === 'sticker') return <p className="shop-say">{t('shop.inAlbum')}</p>;
    if (chosen.kind === 'decoration') {
      const out = shop.placed.includes(chosen.id);
      return (
        <>
          <p className="shop-say">{t(out ? 'shop.inRoom' : 'shop.stowed')}</p>
          <button
            type="button"
            className="shop-do"
            disabled={busy}
            onClick={() => void act(() => onUse(chosen.id, out ? null : IN_THE_ROOM))}
          >
            {t(out ? 'shop.putAway' : 'shop.putOut')}
          </button>
        </>
      );
    }
    // Something to wear: everyone in the room can have it, and whoever has it can give it back.
    const wearer = wearerOf(chosen);
    const row = wearer && !cast.some((character) => character.id === wearer.id) ? [...cast, wearer] : cast;
    return (
      <>
        <p className="shop-say">{t('shop.whoWears')}</p>
        <ul className="shop-wearers">
          {row.map((character) => {
            const on = wearer?.id === character.id;
            return (
              <li key={character.id}>
                <button
                  type="button"
                  className="shop-wearer"
                  style={{ '--who': rigOf(character.rig).color } as CSSProperties}
                  aria-pressed={on}
                  aria-label={t(on ? 'shop.takeOff' : 'shop.wear', { name: character.name })}
                  disabled={busy}
                  onClick={() => void act(() => onUse(chosen.id, on ? null : character.id))}
                >
                  <Face character={character} className="shop-face" />
                  <span>{character.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </>
    );
  };

  return (
    <dialog
      ref={dialog}
      className="shop"
      aria-labelledby="shop-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="shop-card">
        <header className="shop-head">
          <h2 id="shop-title">{t('shop.title')}</h2>
          <p className="shop-purse">
            <StarShape className="star" />
            <span aria-hidden="true">{stars}</span>
            <span className="visually-hidden">{t('stars.count', { count: stars })}</span>
          </p>
          <button type="button" className="shop-close" aria-label={t('shop.close')} onClick={onClose}>
            ×
          </button>
        </header>

        <div className="shop-tabs">
          {SHELVES.map(({ kind, title }) => {
            const sample = shop.things.find((candidate) => candidate.kind === kind);
            return (
              <button
                key={kind}
                type="button"
                className="shop-tab"
                aria-pressed={shelf === kind}
                onClick={() => {
                  setShelf(kind);
                  setPicked(null);
                  setNote(null);
                }}
              >
                {sample && <ThingPicture thing={sample} className="shop-tab-art" />}
                <span id={`shop-${kind}`}>{t(title)}</span>
              </button>
            );
          })}
        </div>

        <section className="shop-shelf" data-kind={shelf} aria-labelledby={`shop-${shelf}`}>
          <ul>
            {shop.things
              .filter((candidate) => candidate.kind === shelf)
              .map((candidate) => {
                const mine = owned(candidate);
                const wearer = mine ? wearerOf(candidate) : null;
                return (
                  <li key={candidate.id}>
                    <button
                      type="button"
                      className={`shop-thing${fresh === candidate.id ? ' is-fresh' : ''}`}
                      data-thing={candidate.id}
                      data-owned={mine}
                      data-used={mine && inUse(candidate)}
                      aria-pressed={picked === candidate.id}
                      onClick={() => {
                        setPicked(candidate.id);
                        setNote(null);
                      }}
                    >
                      <ThingPicture thing={candidate} className="shop-art" />
                      <span className="shop-name">{candidate.name}</span>
                      {mine ? (
                        <span className="visually-hidden">{t('shop.yours')}</span>
                      ) : (
                        <span className="shop-price">
                          <StarShape className="star" />
                          <span aria-hidden="true">{candidate.price}</span>
                          <span className="visually-hidden">
                            {t(candidate.price === 1 ? 'shop.costs.one' : 'shop.costs.many', {
                              price: candidate.price,
                            })}
                          </span>
                        </span>
                      )}
                      {wearer && <Face character={wearer} className="shop-worn-by" />}
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>

        <div className="shop-counter" aria-live="polite">
          {thing ? (
            <>
              <ThingPicture
                key={`${thing.id}-${fresh === thing.id}`}
                thing={thing}
                className={`shop-big${fresh === thing.id ? ' is-fresh' : ''}`}
              />
              <div className="shop-what">
                <p className="shop-what-name">{thing.name}</p>
                {counter(thing)}
                {note && (
                  <p className="shop-note" role="alert">
                    {t(note)}
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="shop-say">{t('shop.pick')}</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
