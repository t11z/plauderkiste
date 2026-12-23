import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';

/**
 * One measure of the typing, week by week: a small chart with one series and one axis. A rate is a
 * line that breaks where a week has no value, a total per week is a row of columns. The number
 * above the plot is the reading: the level of the last four weeks, or the week the pointer is on.
 * Colours and strokes come from the stylesheet, because the page allows no inline styles.
 */

const WIDTH = 360;
const HEIGHT = 156;
const LEFT = 38;
const RIGHT = 352;
const TOP = 12;
const BOTTOM = 124;
const BAR_MAX = 24;

/** The upper end of the axis: the next round number, so that the three ticks read cleanly. */
export function axisMax(max: number): number {
  if (max <= 0) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  // Even steps only, so that the tick in the middle is a whole number too.
  const step = [1, 2, 4, 6, 8, 10].find((factor) => factor * magnitude >= max) ?? 10;
  return Math.max(4, step * magnitude);
}

type Props = {
  title: string;
  form: 'line' | 'columns';
  /** One value per week, oldest first. null: this week has no value. */
  values: Array<number | null>;
  /** Where the name of a month goes: the slot of the first week that begins in it. */
  months: Array<{ index: number; label: string }>;
  /** The reading above the plot, and below it the unit and what the reading stands for. */
  reading: string;
  caption: string;
  /** The slot the pointer is on, shared by the charts that stand side by side. */
  hover: number | null;
  onHover: (index: number | null) => void;
  /** What a screen reader hears in place of the plot. The table below the charts has every number. */
  label: string;
};

export function TrendChart({ title, form, values, months, reading, caption, hover, onHover, label }: Props) {
  const slots = values.length;
  const slot = (RIGHT - LEFT) / slots;
  const top = axisMax(Math.max(0, ...values.map((value) => value ?? 0)));
  const x = (index: number) => LEFT + (index + 0.5) * slot;
  const y = (value: number) => BOTTOM - (value / top) * (BOTTOM - TOP);
  const ticks = [0, top / 2, top];

  // A run is a stretch of weeks that all have a value. The line never bridges a week without one.
  const runs: number[][] = [];
  values.forEach((value, index) => {
    if (value === null) return;
    const last = runs.at(-1);
    if (last && last.at(-1) === index - 1) last.push(index);
    else runs.push([index]);
  });
  const newest = values.findLastIndex((value) => value !== null);
  const point = (index: number) => `${x(index).toFixed(1)},${y(values[index] ?? 0).toFixed(1)}`;

  const move = (event: PointerEvent<SVGSVGElement> | MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    onHover(Math.min(slots - 1, Math.max(0, Math.floor((at - LEFT) / slot))));
  };
  const step = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === 'Escape') onHover(null);
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const from = hover ?? (event.key === 'ArrowLeft' ? slots : -1);
    onHover(Math.min(slots - 1, Math.max(0, from + (event.key === 'ArrowLeft' ? -1 : 1))));
  };

  const width = Math.min(BAR_MAX, slot - 2);
  const column = (index: number, value: number) => {
    const left = x(index) - width / 2;
    const height = BOTTOM - y(value);
    const round = Math.min(4, width / 2, height);
    // Rounded where the value ends, square where it stands on the baseline.
    return `M${left.toFixed(1)},${BOTTOM} v${(-(height - round)).toFixed(1)} q0,${-round} ${round},${-round} h${(width - 2 * round).toFixed(1)} q${round},0 ${round},${round} v${(height - round).toFixed(1)} z`;
  };

  return (
    <figure className="trend">
      <figcaption>
        <span className="trend-title">{title}</span>
        <strong className="trend-reading">{reading}</strong>
        <span className="trend-caption">{caption}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys step through the weeks
        tabIndex={0}
        onPointerMove={move}
        // A finger points by tapping. Its reading stays when the finger is lifted, until the next tap beside it.
        onClick={move}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') onHover(null);
        }}
        onBlur={() => onHover(null)}
        onKeyDown={step}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line className={tick === 0 ? 'trend-axis' : 'trend-grid'} x1={LEFT} x2={RIGHT} y1={y(tick)} y2={y(tick)} />
            <text className="trend-tick" x={LEFT - 6} y={y(tick) + 4} textAnchor="end">
              {Math.round(tick)}
            </text>
          </g>
        ))}
        {months.map((month) => (
          <text key={month.index} className="trend-tick" x={x(month.index)} y={BOTTOM + 18} textAnchor="middle">
            {month.label}
          </text>
        ))}
        {hover !== null && <line className="trend-crosshair" x1={x(hover)} x2={x(hover)} y1={TOP} y2={BOTTOM} />}
        {form === 'columns'
          ? values.map((value, index) =>
              value === null || value <= 0 ? null : (
                <path
                  // biome-ignore lint/suspicious/noArrayIndexKey: a slot is a week, and the weeks never reorder
                  key={index}
                  className={`trend-column${hover === index ? ' is-hover' : ''}`}
                  d={column(index, value)}
                />
              ),
            )
          : runs.map((run) =>
              run.length === 1 ? (
                <circle key={run[0]} className="trend-dot" cx={x(run[0] ?? 0)} cy={y(values[run[0] ?? 0] ?? 0)} r={3} />
              ) : (
                <g key={run[0]}>
                  <path
                    className="trend-wash"
                    d={`M${x(run[0] ?? 0).toFixed(1)},${BOTTOM} L${run.map(point).join(' L')} L${x(run.at(-1) ?? 0).toFixed(1)},${BOTTOM} z`}
                  />
                  <path className="trend-line" d={`M${run.map(point).join(' L')}`} />
                </g>
              ),
            )}
        {form === 'line' && newest >= 0 && (
          <circle className="trend-end" cx={x(newest)} cy={y(values[newest] ?? 0)} r={4.5} />
        )}
        {form === 'line' && hover !== null && values[hover] != null && (
          <circle className="trend-end" cx={x(hover)} cy={y(values[hover] ?? 0)} r={4.5} />
        )}
      </svg>
    </figure>
  );
}
