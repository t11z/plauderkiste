import {
  type Child,
  type ChildReport,
  type FlagReport,
  heatOf,
  levelOf,
  type TrendWeek,
  type TypingLevel,
  type TypingReport,
  trendOf,
  type VisitReport,
  weekBefore,
} from '@plauderkiste/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, Failure } from '../api.ts';
import { KeyboardHeat } from '../components/KeyboardHeat.tsx';
import { TrendChart } from '../components/TrendChart.tsx';
import { Button, ErrorNote, Sheet, useTask } from '../components/ui.tsx';
import { type Translate, useI18n } from '../i18n.tsx';

/** How long something took, in the words of the page: "45 min" or "1 h 20 min". */
export function duration(t: Translate, minutes: number): string {
  return minutes < 60
    ? t('report.minutes', { minutes })
    : t('report.hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
}

type Props = {
  child: Child;
  /** Whether serious notes show what the child wrote. The switch is in the parent area. */
  verbatimOn: boolean;
  onBack: () => void;
  /** The parent session ran out: the parent area asks for the passkey again. */
  onLocked: () => Promise<void>;
  /** Something changed that the list of children shows as well. */
  onChanged: () => Promise<void>;
};

/** What the parent area shows about one child (specification section 11.1). */
export function ChildReportView({ child, verbatimOn, onBack, onLocked, onChanged }: Props) {
  const { t, language, formatDate } = useI18n();
  const [report, setReport] = useState<ChildReport | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const { busy, error, run } = useTask();

  const load = useCallback(async () => {
    try {
      setReport(await api.report(child.id, language));
      setLoadError(null);
    } catch (failure) {
      if (failure instanceof Failure && failure.status === 401) await onLocked();
      else setLoadError(failure);
    }
  }, [child.id, language, onLocked]);

  useEffect(() => {
    void load();
  }, [load]);

  const name = child.nickname;
  return (
    <Sheet title={t('report.title', { name })} wide>
      <div className="sheet-top">
        <Button onClick={onBack}>{t('report.back')}</Button>
      </div>
      {!report ? (
        loadError ? (
          <ErrorNote error={loadError} />
        ) : (
          <p>{t('app.loading')}</p>
        )
      ) : (
        <>
          <section aria-labelledby="report-overview">
            <h2 id="report-overview">{t('report.overview')}</h2>
            <dl className="tiles">
              <div>
                <dt>{t('report.lastVisit')}</dt>
                <dd>{report.summary.lastVisit === null ? t('app.never') : formatDate(report.summary.lastVisit)}</dd>
              </div>
              <div>
                <dt>{t('report.thisWeek')}</dt>
                <dd>{duration(t, report.summary.minutesThisWeek)}</dd>
              </div>
              <div>
                <dt>{t('report.stars')}</dt>
                <dd>{report.summary.stars}</dd>
              </div>
              <div>
                <dt>{t('report.openNotes')}</dt>
                <dd>{report.summary.openFlags}</dd>
              </div>
            </dl>
          </section>
          <NotesSection
            name={name}
            flags={report.flags}
            verbatimOn={verbatimOn}
            busy={busy}
            onSeen={() =>
              run(async () => {
                await api.markNotesSeen(child.id);
                await Promise.all([load(), onChanged()]);
              })
            }
          />
          <ErrorNote error={error} />
          <TypingSection name={name} typing={report.typing} />
          <VisitsSection name={name} visits={report.visits} />
        </>
      )}
    </Sheet>
  );
}

/* ----------------------------------------------------------------------- notes */

/** Notes about worries, as section 10.3 lets parents see them. */
function NotesSection({
  name,
  flags,
  verbatimOn,
  busy,
  onSeen,
}: {
  name: string;
  flags: FlagReport[];
  verbatimOn: boolean;
  busy: boolean;
  onSeen: () => void;
}) {
  const { t, formatDate } = useI18n();
  /** Only a serious note that does not concern the home carries a sentence, a wording or a tip. */
  const detailed = (flag: FlagReport) => flag.level === 'serious' && !flag.homeRelated;
  return (
    <section aria-labelledby="report-notes">
      <h2 id="report-notes">{t('notes.title')}</h2>
      <p>{t('notes.intro', { name })}</p>
      {flags.length === 0 ? (
        <p className="empty">{t('notes.none')}</p>
      ) : (
        <ul className="rows">
          {flags.map((flag) => (
            <li key={flag.id} className={`note note-${flag.level}`}>
              <p className="note-head">
                <strong>{t(`topic.${flag.topic}`)}</strong>
                <span className={`badge badge-${flag.level}`}>{t(`notes.level.${flag.level}`)}</span>
                {!flag.seen && <span className="badge">{t('notes.new')}</span>}
                <span className="note-date">{formatDate(flag.at)}</span>
              </p>
              {flag.paraphrase !== null && (
                <p>
                  <span className="note-label">{t('notes.summary')}</span>
                  {flag.paraphrase}
                </p>
              )}
              {flag.verbatim !== null && (
                <p>
                  <span className="note-label">{t('notes.verbatim', { name })}</span>
                  <q>{flag.verbatim}</q>
                </p>
              )}
              {detailed(flag) && verbatimOn && flag.verbatim === null && (
                <p className="hint">{t('notes.verbatimGone', { name })}</p>
              )}
              {detailed(flag) && (
                <p>
                  <span className="note-label">{t('notes.tip')}</span>
                  {t(`tip.${flag.topic}`)}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {flags.some((flag) => !flag.seen) && (
        <Button disabled={busy} onClick={onSeen}>
          {t('notes.markSeen')}
        </Button>
      )}
      <p className="hint">
        {t('notes.kept')} {flags.some(detailed) && t('notes.tipNote')}
      </p>
    </section>
  );
}

/* ---------------------------------------------------------------------- typing */

const MEASURES = [
  { id: 'speed', form: 'line' },
  { id: 'corrections', form: 'line' },
  { id: 'strokes', form: 'columns' },
  { id: 'minutes', form: 'columns' },
] as const;
type Measure = (typeof MEASURES)[number]['id'];
const RECENT_WEEKS = 4;

function TypingSection({ name, typing }: { name: string; typing: TypingReport }) {
  const { t, language } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const { weeks, thisWeek } = typing;

  const trend = useMemo(() => trendOf(weeks, thisWeek), [weeks, thisWeek]);
  const dates = useMemo(() => {
    const day = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const month = new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' });
    const at = (week: string) => new Date(`${week}T00:00:00Z`);
    return { day: (week: string) => day.format(at(week)), month: (week: string) => month.format(at(week)) };
  }, [language]);
  // The name of a month stands under the first week that begins in it.
  const months = trend.flatMap((entry, index) =>
    index > 0 && entry.week.slice(0, 7) !== trend[index - 1]?.week.slice(0, 7)
      ? [{ index, label: dates.month(entry.week) }]
      : [],
  );

  // The level now, and the level of the four weeks before: the only comparison the page makes.
  const recentFrom = weekBefore(thisWeek, RECENT_WEEKS - 1);
  const beforeFrom = weekBefore(thisWeek, 2 * RECENT_WEEKS - 1);
  const recentWeeks = weeks.filter((week) => week.week >= recentFrom);
  const recent = levelOf(recentWeeks);
  const before = levelOf(weeks.filter((week) => week.week >= beforeFrom && week.week < recentFrom));
  /** A rate holds for a period as it is. A total is read per week, like the columns of its chart. */
  const ofPeriod = (level: TypingLevel, measure: Measure): number | null =>
    measure === 'speed' || measure === 'corrections' ? level[measure] : Math.round(level[measure] / RECENT_WEEKS);
  const ofWeek = (entry: TrendWeek, measure: Measure): number | null => entry[measure];
  const number = new Intl.NumberFormat(language);
  const show = (value: number | null) => (value === null ? t('typing.noValue') : number.format(value));

  const soft = recentWeeks.reduce((sum, week) => sum + week.soft, 0);
  const target = weeks.reduce(
    (sum, week) => ({ chars: sum.chars + week.targetChars, errors: sum.errors + week.targetErrors }),
    { chars: 0, errors: 0 },
  );
  const heat = useMemo(() => heatOf(typing.keys), [typing.keys]);
  const seconds = (ms: number) =>
    new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
  const typedWeeks = trend.filter((entry) => entry.strokes > 0).reverse();

  return (
    <section aria-labelledby="report-typing">
      <h2 id="report-typing">{t('typing.title')}</h2>
      <p>{t('typing.intro', { name })}</p>
      {soft > recent.strokes && <p className="notice">{t('typing.soft', { name })}</p>}
      {typedWeeks.length === 0 ? (
        <p className="empty">{t('typing.none')}</p>
      ) : (
        <>
          <div className="trends">
            {MEASURES.map(({ id, form }) => {
              const hovered = hover === null ? undefined : trend[hover];
              const earlier = ofPeriod(before, id);
              const caption = hovered
                ? `${t(`typing.${id}.unit`)} · ${t('typing.week', { date: dates.day(hovered.week) })}`
                : [
                    t(`typing.${id}.unit`),
                    t('typing.recent'),
                    ...(earlier === null ? [] : [t('typing.before', { value: number.format(earlier) })]),
                  ].join(' · ');
              return (
                <TrendChart
                  key={id}
                  title={t(`typing.${id}`)}
                  form={form}
                  values={trend.map((entry) => ofWeek(entry, id))}
                  months={months}
                  reading={show(hovered ? ofWeek(hovered, id) : ofPeriod(recent, id))}
                  caption={caption}
                  hover={hover}
                  onHover={setHover}
                  label={t('typing.chart', { title: t(`typing.${id}`), unit: t(`typing.${id}.unit`) })}
                />
              );
            })}
          </div>
          <details>
            <summary>{t('typing.table')}</summary>
            <table className="numbers">
              <thead>
                <tr>
                  <th scope="col">{t('typing.table.week')}</th>
                  {MEASURES.map(({ id }) => (
                    <th key={id} scope="col">
                      {t(`typing.${id}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {typedWeeks.map((entry) => (
                  <tr key={entry.week}>
                    <th scope="row">{dates.day(entry.week)}</th>
                    {MEASURES.map(({ id }) => (
                      <td key={id}>{entry[id] === null ? '–' : number.format(entry[id])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">
              {MEASURES.map(({ id }) => `${t(`typing.${id}`)}: ${t(`typing.${id}.unit`)}`).join(' · ')}.{' '}
              {t('typing.rateNote')}
            </p>
          </details>
          {target.chars >= 20 && (
            <p>{t('typing.accuracy', { percent: Math.round((1 - target.errors / target.chars) * 100) })}</p>
          )}
        </>
      )}

      <h3>{t('keys.title')}</h3>
      {heat.averageMs === null ? (
        <p className="empty">{t('keys.none')}</p>
      ) : (
        <>
          <p>{t('keys.intro', { name, seconds: seconds(heat.averageMs) })}</p>
          <KeyboardHeat keys={heat.keys} />
        </>
      )}

      <h3>{t('milestones.title')}</h3>
      <ul className="milestones">
        {typing.milestones.map((milestone) => (
          <li key={milestone.kind} className={milestone.reachedAt === null ? 'is-open' : 'is-reached'}>
            <strong>{t(`milestones.${milestone.kind}`)}</strong>
            <span>
              {milestone.reachedAt === null
                ? t('milestones.open')
                : t('milestones.reached', {
                    date: new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(milestone.reachedAt),
                  })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------------------------------------------------------------- visits */

function VisitsSection({ name, visits }: { name: string; visits: VisitReport[] }) {
  const { t, formatDate } = useI18n();
  return (
    <section aria-labelledby="report-visits">
      <h2 id="report-visits">{t('visits.title')}</h2>
      <p>{t('visits.intro', { name })}</p>
      {visits.length === 0 ? (
        <p className="empty">{t('visits.none')}</p>
      ) : (
        <ul className="rows">
          {visits.map((visit) => (
            <li key={visit.startedAt} className="visit">
              <p className="note-head">
                <strong>{formatDate(visit.startedAt)}</strong>
                <span className="note-date">
                  {visit.endedAt === null
                    ? t('visits.running')
                    : duration(t, Math.max(1, Math.round((visit.endedAt - visit.startedAt) / 60_000)))}
                </span>
              </p>
              {visit.line === null ? <p className="hint">{t('visits.noLine')}</p> : <p>{visit.line}</p>}
              {visit.games.length > 0 && (
                <p className="hint">
                  {t('visits.games', {
                    games: visit.games
                      .map((game) =>
                        game.stars === 1
                          ? t('visits.gameOne', { name: game.name })
                          : t('visits.game', { name: game.name, stars: game.stars }),
                      )
                      .join(', '),
                  })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
