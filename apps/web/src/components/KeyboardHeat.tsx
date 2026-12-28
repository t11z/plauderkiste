import type { KeyHeat, Language } from '@plauderkiste/shared';
import { type KeyboardEvent, useCallback, useRef, useState } from 'react';
import { useI18n } from '../i18n.tsx';
import { useTapBeside } from './ui.tsx';

/**
 * The picture of the keyboard (specification section 9.5): one tile per physical key, shaded by
 * how long the child takes to get to it. The keys are placed by what the browser calls them, so
 * the picture holds for any layout, and a tile shows the character the child typed most with it.
 * What a layout prints on a key the child never used is not known here, so such a tile is empty.
 */

/** The rows of a keyboard by physical key, with how far each row is set in, in key widths. */
const ROWS: Array<{ inset: number; codes: string[] }> = [
  {
    inset: 0,
    codes: [
      'Backquote',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
      'Digit6',
      'Digit7',
      'Digit8',
      'Digit9',
      'Digit0',
      'Minus',
      'Equal',
    ],
  },
  {
    inset: 1.5,
    codes: [
      'KeyQ',
      'KeyW',
      'KeyE',
      'KeyR',
      'KeyT',
      'KeyY',
      'KeyU',
      'KeyI',
      'KeyO',
      'KeyP',
      'BracketLeft',
      'BracketRight',
    ],
  },
  {
    inset: 1.75,
    codes: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash'],
  },
  {
    inset: 1.25,
    codes: ['IntlBackslash', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
  },
];
const UNIT = 40;
const GAP = 4;
const SPACE = { x: 4.25 * UNIT, width: 6 * UNIT };
const WIDTH = 13.75 * UNIT;
const HEIGHT = 5 * UNIT;

type Tile = { code: string; x: number; y: number; width: number };
const TILES: Tile[] = [
  ...ROWS.flatMap((row, line) =>
    row.codes.map((code, index) => ({ code, x: (row.inset + index) * UNIT, y: line * UNIT, width: UNIT })),
  ),
  { code: 'Space', x: SPACE.x, y: 4 * UNIT, width: SPACE.width },
];

/**
 * A small letter reads better as a capital on a key. Anything else stays as it was typed. Which
 * capital a letter has depends on the language the child types in: the Turkish i becomes İ, and I
 * belongs to ı.
 */
function capOf(char: string, typedIn: Language): string {
  const upper = char.toLocaleUpperCase(typedIn);
  return upper.length === 1 ? upper : char;
}

/** typedIn: the child's play language. */
export function KeyboardHeat({ keys, typedIn }: { keys: KeyHeat[]; typedIn: Language }) {
  const { t, language } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const picture = useRef<SVGSVGElement>(null);
  useTapBeside(
    picture,
    active !== null,
    useCallback(() => setActive(null), []),
  );
  const byCode = new Map(keys.map((key) => [key.code, key]));
  const used = TILES.filter((tile) => byCode.has(tile.code));
  const seconds = (ms: number) =>
    new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
  const nameOf = (key: KeyHeat) => (key.code === 'Space' ? t('keys.space') : capOf(key.char, typedIn));

  const current = active ? byCode.get(active) : undefined;
  const readout = !current
    ? t('keys.readoutHint')
    : current.ms === null
      ? t('keys.readoutFew', { key: nameOf(current), count: current.count, undone: current.undone })
      : t('keys.readout', {
          key: nameOf(current),
          count: current.count,
          seconds: seconds(current.ms),
          undone: current.undone,
        });

  const step = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === 'Escape') setActive(null);
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const at = used.findIndex((tile) => tile.code === active);
    const next = event.key === 'ArrowRight' ? at + 1 : at < 0 ? used.length - 1 : at - 1;
    setActive(used[(next + used.length) % used.length]?.code ?? null);
  };

  return (
    <div className="keyboard">
      <svg
        ref={picture}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={t('keys.label')}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys step through the keys
        tabIndex={0}
        onKeyDown={step}
        onBlur={() => setActive(null)}
        // Under a finger a key stays chosen after the tap, until the next one beside the picture.
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setActive(null);
        }}
      >
        {TILES.map((tile) => {
          const key = byCode.get(tile.code);
          const shade = !key ? 'unused' : key.step === null ? 'few' : `step-${key.step}`;
          return (
            <g
              key={tile.code}
              className={`key key-${shade}${active === tile.code ? ' is-active' : ''}`}
              onPointerEnter={() => setActive(key ? tile.code : null)}
            >
              <rect x={tile.x + GAP / 2} y={tile.y + GAP / 2} width={tile.width - GAP} height={UNIT - GAP} rx={7} />
              {key && tile.code !== 'Space' && (
                <text x={tile.x + tile.width / 2} y={tile.y + UNIT / 2 + 6} textAnchor="middle">
                  {capOf(key.char, typedIn)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="keyboard-readout" aria-live="polite">
        {readout}
      </p>
      <p className="keyboard-scale">
        <span>{t('keys.quick')}</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} className={`swatch swatch-${level}`} />
        ))}
        <span>{t('keys.slow')}</span>
        <i className="swatch swatch-few" />
        <span>{t('keys.few')}</span>
      </p>
      <details>
        <summary>{t('keys.table')}</summary>
        <table className="numbers">
          <thead>
            <tr>
              <th scope="col">{t('keys.table.key')}</th>
              <th scope="col">{t('keys.table.count')}</th>
              <th scope="col">{t('keys.table.time')}</th>
              <th scope="col">{t('keys.table.undone')}</th>
            </tr>
          </thead>
          <tbody>
            {[...keys]
              .sort((a, b) => b.count - a.count)
              .map((key) => (
                <tr key={key.code}>
                  <th scope="row">{nameOf(key)}</th>
                  <td>{key.count}</td>
                  <td>{key.ms === null ? '–' : t('keys.seconds', { seconds: seconds(key.ms) })}</td>
                  <td>{key.undone}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
