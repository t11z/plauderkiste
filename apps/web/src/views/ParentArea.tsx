import {
  AVATARS,
  CAST_MIN,
  type Child,
  type ChildInput,
  type ChildRoom,
  DAY_EXTENSION,
  DAY_LIMIT_OPTIONS,
  FORMS_OF_ADDRESS,
  type Invitation,
  type InvitationKind,
  LABEL_MAX_LENGTH,
  LANGUAGES,
  MAX_CHILDREN,
  MAX_DAY_EXTRA,
  NAME_MAX_LENGTH,
  type PairingCode,
  type ParentOverview,
  QUEST_TYPES,
  type QuestType,
  READING_LEVELS,
} from '@plauderkiste/shared';
import { type FormEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, Failure } from '../api.ts';
import { AvatarPicture } from '../components/Avatar.tsx';
import { Qr } from '../components/Qr.tsx';
import { Button, bringIntoView, ConfirmRemove, ErrorNote, Field, Part, Sheet, useTask } from '../components/ui.tsx';
import { LANGUAGE_NAMES, languageLabel, useI18n } from '../i18n.tsx';
import { Sprite } from '../room/Stage.tsx';
import { ChildReportView, duration } from './ChildReport.tsx';
import { CostSection } from './CostSection.tsx';
import { ModelSection } from './ModelSection.tsx';

const isUnauthorized = (error: unknown) => error instanceof Failure && error.status === 401;

/** Runs a change, then reloads the overview. */
type Act = (change: () => Promise<unknown>) => Promise<void>;

type Props = {
  onLeave: () => void;
  /** This browser was paired or unpaired, so the child view has to look again. */
  onDeviceChange: () => void;
  onRecover: () => void;
};

export function ParentArea({ onLeave, onDeviceChange, onRecover }: Props) {
  const { t, language } = useI18n();
  const [overview, setOverview] = useState<ParentOverview | null>(null);
  const [locked, setLocked] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  /** The child whose report is open in place of the sections. */
  const [reportFor, setReportFor] = useState<string | null>(null);
  /** How far down the page the report was opened, to come back to the same child. */
  const cameFrom = useRef(0);
  const openReport = useCallback((childId: string) => {
    cameFrom.current = window.scrollY;
    setReportFor(childId);
  }, []);

  // Characters and places come with their texts in the language the parent reads in.
  const load = useCallback(async () => {
    try {
      setOverview(await api.overview(language));
      setLocked(false);
      setLoadError(null);
    } catch (error) {
      setOverview(null);
      if (isUnauthorized(error)) setLocked(true);
      else setLoadError(error);
    }
  }, [language]);

  useEffect(() => {
    void load();
  }, [load]);

  // Closing the tab or reloading ends the parent session, so the next entry asks for the passkey again.
  useEffect(() => {
    const leave = () => api.logoutOnLeave();
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);

  // A session that ran out while the page was open leads back to the passkey gate instead of an error.
  const act = useCallback<Act>(
    async (change) => {
      try {
        await change();
      } catch (error) {
        if (!isUnauthorized(error)) throw error;
      }
      await load();
    },
    [load],
  );

  // The report begins at its top, and the way back ends where it began.
  useLayoutEffect(() => {
    window.scrollTo(0, reportFor === null ? cameFrom.current : 0);
  }, [reportFor]);

  if (locked) return <Gate onUnlocked={load} onBack={onLeave} onRecover={onRecover} />;

  if (!overview) {
    return (
      <Sheet title={t('parent.title')}>
        {loadError ? <ErrorNote error={loadError} /> : <p>{t('app.loading')}</p>}
        <div className="actions">
          <Button onClick={onLeave}>{t('app.back')}</Button>
        </div>
      </Sheet>
    );
  }

  const reported = overview.children.find((child) => child.id === reportFor);
  if (reported) {
    return (
      <ChildReportView
        child={reported}
        verbatimOn={overview.verbatimOnSerious}
        onBack={() => setReportFor(null)}
        onLocked={load}
        onChanged={load}
      />
    );
  }

  return (
    <Sheet title={t('parent.title')} wide>
      <div className="sheet-top">
        <Button onClick={onLeave}>{t('parent.leave')}</Button>
      </div>
      <ChildrenSection overview={overview} act={act} onReport={openReport} />
      <ReadAloudSection overview={overview} act={act} />
      <WorriesSection overview={overview} act={act} />
      <HelplineSection overview={overview} act={act} />
      <RetentionSection overview={overview} act={act} />
      <DevicesSection overview={overview} act={act} onDeviceChange={onDeviceChange} onLeave={onLeave} />
      <ModelSection overview={overview} act={act} />
      <CostSection overview={overview} act={act} />
      <ParentsSection overview={overview} act={act} />
      <LogSection overview={overview} />
    </Sheet>
  );
}

function Gate({
  onUnlocked,
  onBack,
  onRecover,
}: {
  onUnlocked: () => Promise<void>;
  onBack: () => void;
  onRecover: () => void;
}) {
  const { t } = useI18n();
  const { busy, error, run } = useTask();
  return (
    <Sheet title={t('gate.title')}>
      <ErrorNote error={error} />
      <div className="actions">
        <Button
          look="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api.signIn();
              await onUnlocked();
            })
          }
        >
          {t('gate.submit')}
        </Button>
        <Button onClick={onBack}>{t('app.back')}</Button>
      </div>
      <p>
        <button type="button" className="link" onClick={onRecover}>
          {t('gate.lost')}
        </button>
      </p>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- children */

function ChildrenSection({
  overview,
  act,
  onReport,
}: {
  overview: ParentOverview;
  act: Act;
  onReport: (childId: string) => void;
}) {
  const { t, formatDate } = useI18n();
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  /** The child whose characters are being allowed or excluded. */
  const [choosing, setChoosing] = useState<string | null>(null);
  /** The child whose kinds of small games are being switched on or off. */
  const [gaming, setGaming] = useState<string | null>(null);
  /** The child whose daily limit is being set. */
  const [timing, setTiming] = useState<string | null>(null);
  /** The child whose memory was reset a moment ago, so that the page can say that it happened. */
  const [forgotten, setForgotten] = useState<string | null>(null);
  const { busy, error, run } = useTask();
  const { children, characters, places } = overview;
  const roomOf = (childId: string) => overview.rooms.find((room) => room.childId === childId);
  const summaryOf = (childId: string) => overview.summaries.find((summary) => summary.childId === childId);
  const nameOf = (id: string) => characters.find((character) => character.id === id)?.name ?? id;

  return (
    <Part id="children-title" title={t('children.title')} folds={false}>
      <Sprite characters={characters} />
      {children.length === 0 && editing !== 'new' && <p className="empty">{t('children.none')}</p>}
      <ul className="rows">
        {children.map((child) => {
          const room = roomOf(child.id);
          const summary = summaryOf(child.id);
          if (editing === child.id) {
            return (
              <li key={`${child.id}-form`} ref={bringIntoView}>
                <ChildForm
                  initial={child}
                  onCancel={() => setEditing(null)}
                  onSubmit={async (input) => {
                    await act(() => api.updateChild(child.id, input));
                    setEditing(null);
                  }}
                />
              </li>
            );
          }
          if (choosing === child.id && room) {
            return (
              <li key={`${child.id}-characters`} ref={bringIntoView}>
                <CharactersForm
                  child={child}
                  room={room}
                  characters={characters}
                  onCancel={() => setChoosing(null)}
                  onSubmit={async (excluded) => {
                    await act(() => api.setExclusions(child.id, excluded));
                    setChoosing(null);
                  }}
                />
              </li>
            );
          }
          if (gaming === child.id && room) {
            return (
              <li key={`${child.id}-games`} ref={bringIntoView}>
                <GamesForm
                  child={child}
                  room={room}
                  onCancel={() => setGaming(null)}
                  onSubmit={async (off) => {
                    await act(() => api.setQuestTypes(child.id, off));
                    setGaming(null);
                  }}
                />
              </li>
            );
          }
          if (timing === child.id && room) {
            return (
              <li key={`${child.id}-time`} ref={bringIntoView}>
                <TimeForm
                  child={child}
                  room={room}
                  onClose={() => setTiming(null)}
                  onSubmit={async (minutes) => {
                    await act(() => api.setDayLimit(child.id, minutes));
                    setTiming(null);
                  }}
                  onExtend={() => act(() => api.extendDay(child.id))}
                />
              </li>
            );
          }
          return (
            <li key={child.id} ref={bringIntoView} className="row child">
              <AvatarPicture avatar={child.avatar} size={56} />
              <div className="row-text">
                <strong>
                  {child.nickname}
                  {summary && summary.openFlags > 0 && (
                    <span className={`badge${summary.openSerious > 0 ? ' badge-serious' : ''}`}>
                      {t('children.newNotes', { count: summary.openFlags })}
                    </span>
                  )}
                </strong>
                {summary && (
                  <span>
                    {summary.lastVisit === null
                      ? t('children.summaryNone')
                      : t('children.summary', {
                          last: formatDate(summary.lastVisit),
                          time: duration(t, summary.minutesThisWeek),
                          stars: summary.stars,
                        })}
                  </span>
                )}
                <span>
                  {LANGUAGE_NAMES[child.language]} ·{' '}
                  {t('app.pair', {
                    label: t('children.readingLevel'),
                    value: t(`children.readingLevel.${child.readingLevel}`),
                  })}
                </span>
                {room && (
                  <span>
                    {t('children.room', {
                      cast: room.cast.map(nameOf).join(', '),
                      place: places.find((place) => place.id === room.place)?.name ?? room.place,
                    })}
                  </span>
                )}
                {room && <span>{dayLine(t, room)}</span>}
                {room && room.questTypesOff.length > 0 && (
                  <span>
                    {room.questTypesOff.length === QUEST_TYPES.length
                      ? t('children.gamesNone')
                      : t('children.gamesOff', {
                          kinds: room.questTypesOff.map((kind) => t(`games.kind.${kind}`)).join(', '),
                        })}
                  </span>
                )}
              </div>
              <div className="row-actions">
                <Button look="primary" onClick={() => onReport(child.id)}>
                  {t('children.report')}
                </Button>
                <Button onClick={() => setEditing(child.id)}>{t('children.edit')}</Button>
                <Button onClick={() => setChoosing(child.id)}>{t('children.characters')}</Button>
                <Button onClick={() => setGaming(child.id)}>{t('children.games')}</Button>
                <Button onClick={() => setTiming(child.id)}>{t('children.time')}</Button>
                <ConfirmRemove
                  label={t('children.resetMemory')}
                  question={t('children.resetMemoryQuestion', { name: child.nickname })}
                  confirmLabel={t('children.resetMemoryConfirm')}
                  busy={busy}
                  onConfirm={() =>
                    run(async () => {
                      setForgotten(null);
                      await act(() => api.resetMemory(child.id));
                      setForgotten(child.nickname);
                    })
                  }
                />
                <ConfirmRemove
                  label={t('app.remove')}
                  question={t('children.removeQuestion', { name: child.nickname })}
                  busy={busy}
                  onConfirm={() => run(() => act(() => api.removeChild(child.id)))}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {forgotten !== null && <p role="status">{t('children.resetMemoryDone', { name: forgotten })}</p>}
      <ErrorNote error={error} />
      {editing === 'new' ? (
        <ChildForm
          initial={null}
          taken={children.map((child) => child.avatar)}
          onCancel={() => setEditing(null)}
          onSubmit={async (input) => {
            await act(() => api.createChild(input));
            setEditing(null);
          }}
        />
      ) : (
        children.length < MAX_CHILDREN && (
          <Button look="primary" onClick={() => setEditing('new')}>
            {t('children.add')}
          </Button>
        )
      )}
    </Part>
  );
}

function ChildForm({
  initial,
  taken = [],
  onSubmit,
  onCancel,
}: {
  initial: Child | null;
  taken?: string[];
  onSubmit: (input: ChildInput) => Promise<void>;
  onCancel: () => void;
}) {
  const { t, language } = useI18n();
  const [input, setInput] = useState<ChildInput>(() => ({
    nickname: initial?.nickname ?? '',
    address: initial?.address ?? 'neutral',
    avatar: initial?.avatar ?? AVATARS.find((avatar) => !taken.includes(avatar)) ?? AVATARS[0],
    language: initial?.language ?? language,
    readingLevel: initial?.readingLevel ?? 2,
  }));
  const { busy, error, run } = useTask();
  const set = <K extends keyof ChildInput>(key: K, value: ChildInput[K]) =>
    setInput((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => onSubmit({ ...input, nickname: input.nickname.trim() }));
  };

  return (
    <form onSubmit={submit} className="stack panel">
      <Field label={t('children.nickname')} hint={t('children.nicknameHint')}>
        {(id, hintId) => (
          <input
            id={id}
            aria-describedby={hintId}
            value={input.nickname}
            onChange={(event) => set('nickname', event.target.value)}
            maxLength={NAME_MAX_LENGTH}
            autoComplete="off"
            required
          />
        )}
      </Field>

      <fieldset>
        <legend>{t('children.avatar')}</legend>
        <div className="avatar-choice">
          {AVATARS.map((avatar) => (
            <label key={avatar}>
              <input
                type="radio"
                name="avatar"
                value={avatar}
                checked={input.avatar === avatar}
                onChange={() => set('avatar', avatar)}
              />
              <AvatarPicture avatar={avatar} size={64} />
              <span className="visually-hidden">{t(`avatar.${avatar}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>{t('children.address')}</legend>
        <div className="choice">
          {FORMS_OF_ADDRESS.map((address) => (
            <label key={address}>
              <input
                type="radio"
                name="address"
                value={address}
                checked={input.address === address}
                onChange={() => set('address', address)}
              />
              {t(`children.address.${address}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <Field label={t('children.language')}>
        {(id) => (
          <select
            id={id}
            value={input.language}
            onChange={(event) => set('language', event.target.value as ChildInput['language'])}
          >
            {LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageLabel(code, t)}
              </option>
            ))}
          </select>
        )}
      </Field>

      <fieldset>
        <legend>{t('children.readingLevel')}</legend>
        <div className="choice">
          {READING_LEVELS.map((level) => (
            <label key={level}>
              <input
                type="radio"
                name="readingLevel"
                value={level}
                checked={input.readingLevel === level}
                onChange={() => set('readingLevel', level)}
              />
              {t(`children.readingLevel.${level}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <ErrorNote error={error} />
      <div className="actions">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        <Button onClick={onCancel}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}

/**
 * Whom a child may put into its room (specification section 6.1). Parents do not fill the room;
 * they only take characters out of the choice, and at least three stay in it.
 */
function CharactersForm({
  child,
  room,
  characters,
  onSubmit,
  onCancel,
}: {
  child: Child;
  room: ChildRoom;
  characters: ParentOverview['characters'];
  onSubmit: (excluded: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [excluded, setExcluded] = useState<string[]>(room.excluded);
  const { busy, error, run } = useTask();
  const allowed = characters.length - excluded.length;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => onSubmit(excluded));
  };

  return (
    <form onSubmit={submit} className="stack panel">
      <h3>{t('exclusions.title', { name: child.nickname })}</h3>
      <ul className="character-choice">
        {characters.map((character) => {
          const isAllowed = !excluded.includes(character.id);
          return (
            <li key={character.id}>
              <label>
                <input
                  type="checkbox"
                  checked={isAllowed}
                  // The last three cannot be taken out: a room needs three characters.
                  disabled={isAllowed && allowed <= CAST_MIN}
                  onChange={(event) =>
                    setExcluded((current) =>
                      event.target.checked ? current.filter((id) => id !== character.id) : [...current, character.id],
                    )
                  }
                />
                <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                  <use href={`#face-${character.id}`} width="100" height="100" />
                </svg>
                <span>
                  <strong>{character.name}</strong> · {character.role}
                  {room.cast.includes(character.id) && <em> · {t('exclusions.inRoom')}</em>}
                  <br />
                  {character.intro}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="hint">
        {t('exclusions.allowed', { count: allowed, total: characters.length })}. {t('exclusions.leaving')}
      </p>
      <ErrorNote error={error} />
      <div className="actions stays">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        <Button onClick={onCancel}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}

/** Which kinds of quests the characters offer to a child (specification section 8.2). All of them may be off. */
function GamesForm({
  child,
  room,
  onSubmit,
  onCancel,
}: {
  child: Child;
  room: ChildRoom;
  onSubmit: (off: QuestType[]) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [off, setOff] = useState<QuestType[]>(room.questTypesOff);
  const { busy, error, run } = useTask();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => onSubmit(off));
  };

  return (
    <form onSubmit={submit} className="stack panel">
      <h3>{t('games.title', { name: child.nickname })}</h3>
      <ul className="character-choice plain">
        {QUEST_TYPES.map((kind) => (
          <li key={kind}>
            <label>
              <input
                type="checkbox"
                checked={!off.includes(kind)}
                onChange={(event) =>
                  setOff((current) =>
                    event.target.checked ? current.filter((other) => other !== kind) : [...current, kind],
                  )
                }
              />
              <span>
                <strong>{t(`games.kind.${kind}`)}</strong>
                <br />
                {t(`games.kind.${kind}.hint`)}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="hint">{t('games.running')}</p>
      <ErrorNote error={error} />
      <div className="actions">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        <Button onClick={onCancel}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}

/** How much of today's time in the room a child has used (specification section 4.6). */
function dayLine(t: ReturnType<typeof useI18n>['t'], { day }: ChildRoom): string {
  return day.limit === null
    ? t('time.todayOpen', { used: day.used })
    : t('time.today', { used: day.used, total: day.limit + day.extra });
}

/**
 * The daily limit of a child, and more time for the day that is running (specification section
 * 4.6). The limit is saved with the form. More time is given at once, because a child is waiting.
 */
function TimeForm({
  child,
  room,
  onSubmit,
  onExtend,
  onClose,
}: {
  child: Child;
  room: ChildRoom;
  onSubmit: (minutes: number | null) => Promise<void>;
  onExtend: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { day } = room;
  const [limit, setLimit] = useState<number | null>(day.limit);
  const { busy, error, run } = useTask();
  // A limit that was set some other way is still shown as what it is.
  const options = [...new Set([...DAY_LIMIT_OPTIONS, ...(day.limit === null ? [] : [day.limit])])].sort(
    (a, b) => a - b,
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => onSubmit(limit));
  };

  return (
    <form onSubmit={submit} className="stack panel">
      <h3>{t('time.title', { name: child.nickname })}</h3>
      <Field label={t('time.limit')} hint={t('time.limitHint')}>
        {(id, hintId) => (
          <select
            id={id}
            aria-describedby={hintId}
            value={limit === null ? 'none' : String(limit)}
            onChange={(event) => setLimit(event.target.value === 'none' ? null : Number(event.target.value))}
          >
            {options.map((minutes) => (
              <option key={minutes} value={minutes}>
                {t('time.minutes', { count: minutes })}
              </option>
            ))}
            <option value="none">{t('time.none')}</option>
          </select>
        )}
      </Field>
      <p role="status">{dayLine(t, room)}</p>
      {day.limit !== null && (
        <div className="actions">
          <Button disabled={busy || day.extra >= MAX_DAY_EXTRA} onClick={() => void run(onExtend)}>
            {t('time.extend', { count: DAY_EXTENSION })}
          </Button>
        </div>
      )}
      <ErrorNote error={error} />
      <div className="actions">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        <Button onClick={onClose}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}

/* --------------------------------------------------------------------- worries */

/**
 * What parents get to see of a child's worries (specification section 10.3), and the one switch
 * there is: whether a serious note shows what the child wrote. It is off unless a parent turns it
 * on, turning it on asks once more, and each change is logged with the account.
 */
function WorriesSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t } = useI18n();
  const { busy, error, run } = useTask();
  const on = overview.verbatimOnSerious;
  return (
    <Part id="worries-title" title={t('worries.title')}>
      <div className="group">
        <h3>{t('worries.verbatimTitle')}</h3>
        <p role="status">{on ? t('worries.verbatimOn') : t('worries.verbatimOff')}</p>
        <ErrorNote error={error} />
        {on ? (
          <Button disabled={busy} onClick={() => run(() => act(() => api.setVerbatim(false)))}>
            {t('worries.switchOff')}
          </Button>
        ) : (
          <ConfirmRemove
            label={t('worries.switchOn')}
            question={t('worries.switchOnQuestion')}
            confirmLabel={t('worries.switchOnConfirm')}
            busy={busy}
            onConfirm={() => run(() => act(() => api.setVerbatim(true)))}
          />
        )}
      </div>
      <SecondCheck overview={overview} act={act} />
      <Webhook overview={overview} act={act} />
    </Part>
  );
}

/** The switch for the second reading of every message (specification section 10.1). */
function SecondCheck({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t } = useI18n();
  const { busy, error, run } = useTask();
  const hintId = useId();
  // The box shows the press at once and not only when the server has answered.
  const [on, setOn] = useState(overview.secondCheck);
  useEffect(() => setOn(overview.secondCheck), [overview.secondCheck]);
  const change = (next: boolean) => {
    setOn(next);
    void run(async () => {
      try {
        await act(() => api.setSecondCheck(next));
      } catch (failure) {
        setOn(!next);
        throw failure;
      }
    });
  };
  return (
    <div className="group">
      <h3>{t('worries.checkTitle')}</h3>
      <div className="choice">
        <label>
          <input
            type="checkbox"
            checked={on}
            disabled={busy}
            aria-describedby={hintId}
            onChange={(event) => change(event.target.checked)}
          />
          {t('worries.check')}
        </label>
      </div>
      <p id={hintId} className="hint">
        {t('worries.checkHint')}
      </p>
      <ErrorNote error={error} />
    </div>
  );
}

/** The address that is called when a serious note is stored (specification section 11.4). */
function Webhook({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t, language, formatDate } = useI18n();
  const { busy, error, run } = useTask();
  const [address, setAddress] = useState('');
  const [entering, setEntering] = useState(false);
  const { target, last } = overview.webhook;

  if (target === null && !entering) {
    return (
      <div className="group">
        <h3>{t('worries.hookTitle')}</h3>
        <p className="empty">{t('worries.hookNone')}</p>
        <Button onClick={() => setEntering(true)}>{t('worries.hookEnter')}</Button>
      </div>
    );
  }

  if (target === null) {
    // The address is a secret of its own and is not kept in the page once the form closes.
    const close = () => {
      setAddress('');
      setEntering(false);
    };
    const onSubmit = (event: FormEvent) => {
      event.preventDefault();
      void run(async () => {
        await act(() => api.setWebhook(address, language));
        close();
      });
    };
    return (
      <form onSubmit={onSubmit} className="group">
        <h3>{t('worries.hookTitle')}</h3>
        <Field label={t('worries.hookAddress')} hint={t('worries.hookHint')}>
          {(id, hintId) => (
            <input
              id={id}
              type="url"
              required
              maxLength={2000}
              autoComplete="off"
              spellCheck={false}
              placeholder="https://"
              aria-describedby={hintId}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          )}
        </Field>
        <ErrorNote error={error} />
        <div className="actions">
          <Button look="primary" type="submit" disabled={busy}>
            {t('app.save')}
          </Button>
          <Button onClick={close}>{t('app.cancel')}</Button>
        </div>
      </form>
    );
  }

  const outcome = () => {
    if (last === null) return t('worries.hookNever');
    const date = formatDate(last.at);
    if (last.status === null) return t('worries.hookNoAnswer', { date });
    return t(last.ok ? 'worries.hookOk' : 'worries.hookFailed', { date, status: last.status });
  };
  return (
    <div className="group">
      <h3>{t('worries.hookTitle')}</h3>
      <p>{t('worries.hookTarget', { target })}</p>
      <p role="status">{outcome()}</p>
      <ErrorNote error={error} />
      <div className="actions">
        <Button disabled={busy} onClick={() => run(() => act(() => api.testWebhook()))}>
          {t('worries.hookTest')}
        </Button>
        <ConfirmRemove
          label={t('worries.hookRemove')}
          question={t('worries.hookRemoveQuestion')}
          busy={busy}
          onConfirm={() => run(() => act(() => api.removeWebhook()))}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- retention */

/** The steps the form offers. The server takes every whole number of days up to the maximum. */
const RETENTION_STEPS = [0, 7, 14, 30, 60, 90];

/** How long the wording of the conversations is kept (specification section 16.2). */
function RetentionSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t } = useI18n();
  const { busy, error, run } = useTask();
  const days = overview.verbatimDays;
  const steps = RETENTION_STEPS.includes(days) ? RETENTION_STEPS : [...RETENTION_STEPS, days].sort((a, b) => a - b);
  const name = (step: number) => {
    if (step === 0) return t('retention.visit');
    return t('retention.days', { count: step });
  };
  return (
    <Part id="retention-title" title={t('retention.title')}>
      <Field label={t('retention.wording')} hint={t('retention.hint')}>
        {(id, hintId) => (
          <select
            id={id}
            aria-describedby={hintId}
            value={days}
            disabled={busy}
            onChange={(event) => {
              const next = Number(event.target.value);
              void run(() => act(() => api.setRetention(next)));
            }}
          >
            {steps.map((step) => (
              <option key={step} value={step}>
                {name(step)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <ErrorNote error={error} />
    </Part>
  );
}

/** The button on a speech bubble that reads it aloud, for every room (specification section 15.4). */
function ReadAloudSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t } = useI18n();
  const { busy, error, run } = useTask();
  const hintId = useId();
  // The box shows the press at once and not only when the server has answered.
  const [on, setOn] = useState(overview.readAloud);
  useEffect(() => setOn(overview.readAloud), [overview.readAloud]);
  const change = (next: boolean) => {
    setOn(next);
    void run(async () => {
      try {
        await act(() => api.setReadAloud(next));
      } catch (failure) {
        setOn(!next);
        throw failure;
      }
    });
  };
  return (
    <Part id="read-aloud-title" title={t('readAloud.title')}>
      <div className="choice">
        <label>
          <input
            type="checkbox"
            checked={on}
            disabled={busy}
            aria-describedby={hintId}
            onChange={(event) => change(event.target.checked)}
          />
          {t('readAloud.switch')}
        </label>
      </div>
      <p id={hintId} className="hint">
        {t('readAloud.hint')}
      </p>
      <ErrorNote error={error} />
    </Part>
  );
}

/* ------------------------------------------------------------------------- log */

/** What parents did that has consequences, with time and account (specification section 11.1). */
function LogSection({ overview }: { overview: ParentOverview }) {
  const { t, formatDate } = useI18n();
  return (
    <Part id="log-title" title={t('log.title')}>
      {overview.actions.length === 0 ? (
        <p className="empty">{t('log.none')}</p>
      ) : (
        <ul className="log">
          {overview.actions.map((entry, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two lines can share a moment, and the list is never reordered
            <li key={index}>
              <span className="note-date">{formatDate(entry.at)}</span>
              {t(`log.${entry.action}`, { parent: entry.parentName, subject: entry.subject })}
            </li>
          ))}
        </ul>
      )}
    </Part>
  );
}

/* -------------------------------------------------------------------- helpline */

/** Which country's helpline the child view shows after a serious worry (specification section 10.5). */
function HelplineSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t, language } = useI18n();
  const { busy, error, run } = useTask();
  const { country, entries } = overview.helpline;
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([language], { type: 'region' });
    return entries
      .map((entry) => ({ ...entry, label: names.of(entry.country) ?? entry.country }))
      .sort((a, b) => a.label.localeCompare(b.label, language));
  }, [entries, language]);
  const chosen = countries.find((entry) => entry.country === country);
  const day = (date: string) =>
    new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

  return (
    <Part id="helpline-title" title={t('helpline.title')}>
      <Field label={t('helpline.country')} hint={t('helpline.missing')}>
        {(id, hintId) => (
          <select
            id={id}
            aria-describedby={hintId}
            value={country ?? ''}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.value || null;
              void run(() => act(() => api.setHelplineCountry(next)));
            }}
          >
            <option value="">{t('helpline.none')}</option>
            {countries.map((entry) => (
              <option key={entry.country} value={entry.country}>
                {entry.label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <p role="status">
        {chosen
          ? t('helpline.entry', { name: chosen.name, number: chosen.number, date: day(chosen.verified) })
          : t('helpline.noneHint')}
      </p>
      <ErrorNote error={error} />
    </Part>
  );
}

/* --------------------------------------------------------------------- devices */

function DevicesSection({
  overview,
  act,
  onDeviceChange,
  onLeave,
}: {
  overview: ParentOverview;
  act: Act;
  onDeviceChange: () => void;
  onLeave: () => void;
}) {
  const { t, formatDate } = useI18n();
  const { children, devices } = overview;
  const [label, setLabel] = useState(() => t('devices.labelDefault'));
  // New profiles are included unless the parent takes them out, so the set holds the exceptions.
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [code, setCode] = useState<PairingCode | null>(null);
  const [pairedHere, setPairedHere] = useState(false);
  const { busy, error, run } = useTask();

  const childIds = children.filter((child) => !excluded.has(child.id)).map((child) => child.id);
  const nameOf = (id: string) => children.find((child) => child.id === id)?.nickname ?? '';
  const ready = childIds.length > 0 && label.trim().length > 0;
  const input = { childIds, label: label.trim() };

  const toggle = (id: string) =>
    setExcluded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Part id="devices-title" title={t('devices.title')}>
      {devices.length === 0 && <p className="empty">{t('devices.none')}</p>}
      <ul className="rows">
        {devices.map((device) => (
          <li key={device.id} className="row">
            <div className="row-text">
              <strong>
                {device.label}
                {device.isThisDevice && <span className="badge">{t('devices.thisDevice')}</span>}
              </strong>
              <span>
                {device.childIds.map(nameOf).join(', ')} ·{' '}
                {t('devices.lastUsed', { date: formatDate(device.lastSeenAt) })}
              </span>
            </div>
            <div className="row-actions">
              <ConfirmRemove
                label={t('devices.unpair')}
                question={t('devices.unpairQuestion', { name: device.label })}
                busy={busy}
                onConfirm={() =>
                  run(async () => {
                    await act(() => api.unpairDevice(device.id));
                    if (device.isThisDevice) {
                      setPairedHere(false);
                      onDeviceChange();
                    }
                  })
                }
              />
            </div>
          </li>
        ))}
      </ul>

      {children.length === 0 ? (
        <p className="empty">{t('devices.needChild')}</p>
      ) : (
        <div className="stack panel">
          <Field label={t('devices.label')}>
            {(id) => (
              <input
                id={id}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                maxLength={LABEL_MAX_LENGTH}
                autoComplete="off"
              />
            )}
          </Field>
          <fieldset>
            <legend>{t('devices.profiles')}</legend>
            <div className="choice">
              {children.map((child) => (
                <label key={child.id}>
                  <input type="checkbox" checked={!excluded.has(child.id)} onChange={() => toggle(child.id)} />
                  {child.nickname}
                </label>
              ))}
            </div>
          </fieldset>
          <ErrorNote error={error} />
          <div className="actions">
            <Button
              look="primary"
              disabled={busy || !ready}
              onClick={() =>
                run(async () => {
                  await act(() => api.pairThisDevice(input));
                  setPairedHere(true);
                  onDeviceChange();
                })
              }
            >
              {t('devices.pairThis')}
            </Button>
            <Button disabled={busy || !ready} onClick={() => run(async () => setCode(await api.pairingCode(input)))}>
              {t('devices.pairOther')}
            </Button>
          </div>
          {pairedHere && (
            <p className="notice" role="status">
              {t('devices.paired')}{' '}
              <button type="button" className="link" onClick={onLeave}>
                {t('devices.openChildView')}
              </button>
            </p>
          )}
          {code && (
            <div className="handover" role="status">
              <Qr value={code.url} label={t('devices.codeTitle')} />
              <div>
                <h3>{t('devices.codeTitle')}</h3>
                <p className="code" data-testid="pairing-code">
                  {code.code}
                </p>
                <p className="hint">{t('devices.codeHint')}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </Part>
  );
}

/* --------------------------------------------------------- parents and passkeys */

function ParentsSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t, formatDate } = useI18n();
  const [link, setLink] = useState<(Invitation & { kind: InvitationKind }) | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useTask();

  const invite = (kind: InvitationKind) =>
    run(async () => {
      setCopied(false);
      setLink({ ...(await api.invite(kind)), kind });
    });

  return (
    <Part id="parents-title" title={t('parents.title')}>
      <ul className="rows">
        {overview.parents.map((parent) => (
          <li key={parent.id} className="row">
            <div className="row-text">
              <strong>
                {parent.displayName}
                {parent.isYou && <span className="badge">{t('app.you')}</span>}
              </strong>
              <span>{t('parents.passkeyCount', { count: parent.passkeys })}</span>
            </div>
            {!parent.isYou && (
              <div className="row-actions">
                <ConfirmRemove
                  label={t('app.remove')}
                  question={t('parents.removeQuestion', { name: parent.displayName })}
                  busy={busy}
                  onConfirm={() => run(() => act(() => api.removeParent(parent.id)))}
                />
              </div>
            )}
          </li>
        ))}
      </ul>

      <h3>{t('parents.yourPasskeys')}</h3>
      <ul className="rows">
        {overview.passkeys.map((passkey) => (
          <li key={passkey.id} className="row">
            <div className="row-text">
              <span>
                {t('parents.passkeyCreated', { date: formatDate(passkey.createdAt) })} ·{' '}
                {t('parents.passkeyUsed', {
                  date: passkey.lastUsedAt ? formatDate(passkey.lastUsedAt) : t('app.never'),
                })}
              </span>
            </div>
            {overview.passkeys.length > 1 && (
              <div className="row-actions">
                <ConfirmRemove
                  label={t('app.remove')}
                  question={t('parents.removePasskeyQuestion')}
                  busy={busy}
                  onConfirm={() => run(() => act(() => api.removePasskey(passkey.id)))}
                />
              </div>
            )}
          </li>
        ))}
      </ul>

      <ErrorNote error={error} />
      <div className="actions">
        <Button disabled={busy} onClick={() => invite('parent')}>
          {t('parents.invite')}
        </Button>
        <Button disabled={busy} onClick={() => invite('passkey')}>
          {t('parents.addPasskey')}
        </Button>
      </div>
      {link && (
        <div className="handover" role="status">
          <Qr value={link.url} label={t(link.kind === 'parent' ? 'parents.inviteTitle' : 'parents.addPasskeyTitle')} />
          <div>
            <h3>{t(link.kind === 'parent' ? 'parents.inviteTitle' : 'parents.addPasskeyTitle')}</h3>
            <input
              className="link-output"
              readOnly
              value={link.url}
              aria-label={t('parents.inviteTitle')}
              data-testid="invitation-link"
              onFocus={(event) => event.target.select()}
            />
            <p className="hint">{t('parents.linkHint')}</p>
            <Button
              onClick={() =>
                navigator.clipboard.writeText(link.url).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {t(copied ? 'parents.copied' : 'parents.copy')}
            </Button>
          </div>
        </div>
      )}
    </Part>
  );
}
