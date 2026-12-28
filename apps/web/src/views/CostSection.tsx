import {
  type Budget,
  type CostModel,
  type CostOverview,
  MAX_BUDGET,
  MAX_PRICE,
  MAX_START_DAY,
  type ParentOverview,
  type Price,
  type ProviderId,
  type UsageTask,
} from '@plauderkiste/shared';
import { type FormEvent, useMemo, useState } from 'react';
import { api } from '../api.ts';
import { Button, ErrorNote, Field, Part, useNarrow, useTask } from '../components/ui.tsx';
import { type TextKey, useI18n } from '../i18n.tsx';
import { PROVIDER_NAMES } from './ModelSection.tsx';

/** Runs a change, then reloads the overview. A parent session that ran out leads back to the passkey gate. */
type Act = (change: () => Promise<unknown>) => Promise<void>;

const TASKS: Record<UsageTask, TextKey> = {
  dialogue: 'cost.task.dialogue',
  check: 'cost.task.check',
  summary: 'cost.task.summary',
  test: 'cost.task.test',
};

const DAY = 24 * 60 * 60_000;
const START_DAYS = Array.from({ length: MAX_START_DAY }, (_, index) => index + 1);

/** Amounts are US dollars in every language, because that is what the providers charge in. */
function formats(language: string) {
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' });
  const rate = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
  const count = new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 });
  const share = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 });
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' });
  const ordinal = new Intl.DateTimeFormat(language, { day: 'numeric', timeZone: 'UTC' });
  return {
    /** An amount too small for two digits is still not nothing. */
    money: (value: number) => (value > 0 && value < 0.005 ? `< ${money.format(0.01)}` : money.format(value)),
    rate: (value: number) => rate.format(value),
    tokens: (value: number) => count.format(value),
    share: (value: number) => share.format(value),
    day: (day: string) => date.format(Date.parse(`${day}T00:00:00Z`)),
    /** The day after: where the next period begins. */
    dayAfter: (day: string) => date.format(Date.parse(`${day}T00:00:00Z`) + DAY),
    /** A day of the month the way the language writes it in a date. */
    dayOfMonth: (day: number) => ordinal.format(Date.UTC(2024, 0, day)),
  };
}

type Open = 'budget' | { provider: string; model: string } | null;

/**
 * What the application has cost in the running period and will probably cost by its end, the
 * budget, and the prices the estimate rests on (specification section 11.3).
 */
export function CostSection({ overview, act }: { overview: ParentOverview; act: Act }) {
  const { t, language } = useI18n();
  const { cost, children } = overview;
  const [open, setOpen] = useState<Open>(null);
  const { busy, error, run } = useTask();
  const narrow = useNarrow();
  const format = useMemo(() => formats(language), [language]);

  const change = (task: () => Promise<CostOverview>) =>
    run(() =>
      act(async () => {
        await task();
        setOpen(null);
      }),
    );
  const providerName = (provider: string) =>
    provider in PROVIDER_NAMES ? t(PROVIDER_NAMES[provider as ProviderId]) : provider;
  const childName = (childId: string | null) =>
    children.find((child) => child.id === childId)?.nickname ?? t('cost.noProfile');
  const priced = cost.models.find((model) => typeof open === 'object' && open !== null && same(model, open));
  const used = cost.budget ? cost.soFar / cost.budget.amount : 0;
  const amountOf = (model: CostModel) => (model.cost === null ? t('cost.noAmount') : format.money(model.cost));
  const priceButton = (model: CostModel) =>
    model.source !== 'free' && (
      <Button
        disabled={busy}
        onClick={() => setOpen({ provider: model.provider, model: model.model })}
        aria-label={t(model.price === null ? 'cost.setPriceFor' : 'cost.changePriceFor', { model: model.model })}
      >
        {t('cost.price')}
      </Button>
    );

  return (
    <Part id="cost-title" title={t('cost.title')} startsOpen={cost.state === 'warning' || cost.state === 'reached'}>
      <dl className="tiles">
        <div>
          <dt>{t('cost.soFar', { date: format.day(cost.period.start) })}</dt>
          <dd>{format.money(cost.soFar)}</dd>
        </div>
        <div>
          <dt>{t('cost.projected', { date: format.day(cost.period.end) })}</dt>
          <dd>{format.money(cost.projected)}</dd>
        </div>
        {cost.budget && (
          <div>
            <dt>{t('cost.budget')}</dt>
            <dd>{t('cost.budgetUsed', { share: format.share(used), amount: format.money(cost.budget.amount) })}</dd>
          </div>
        )}
      </dl>
      {cost.budget && (
        <progress
          className="meter"
          max={1}
          value={Math.min(used, 1)}
          aria-label={t('cost.budgetUsed', { share: format.share(used), amount: format.money(cost.budget.amount) })}
        />
      )}
      {cost.state === 'warning' && (
        <p className="warning" role="status">
          {t('cost.warning', { share: format.share(used) })}
        </p>
      )}
      {cost.state === 'reached' && (
        <p className="warning" role="status">
          {cost.stopped ? t('cost.stopped', { date: format.dayAfter(cost.period.end) }) : t('cost.reached')}
        </p>
      )}

      {cost.byChild.length > 0 && (
        <table className="numbers">
          <thead>
            <tr>
              <th scope="col">{t('cost.child')}</th>
              <th scope="col">{t('cost.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {cost.byChild.map((entry) => (
              <tr key={entry.childId ?? ''}>
                <th scope="row">{childName(entry.childId)}</th>
                <td>{format.money(entry.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {cost.byTask.length > 0 && (
        <table className="numbers">
          <thead>
            <tr>
              <th scope="col">{t('cost.task')}</th>
              <th scope="col">{t('cost.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {cost.byTask.map((entry) => (
              <tr key={entry.task}>
                <th scope="row">{t(TASKS[entry.task])}</th>
                <td>{format.money(entry.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {cost.models.length === 0 ? (
        <p className="empty">{t('cost.none')}</p>
      ) : narrow ? (
        // Eight columns do not fit a phone: there every model is a small sheet of its own.
        <ul className="rows">
          {cost.models.map((model) => (
            <li key={`${model.provider}/${model.model}`} className="row model">
              <div className="row-text">
                <span>{providerName(model.provider)}</span>
                <strong>
                  {model.model}
                  {model.source === 'own' && <span className="badge badge-mild">{t('cost.own')}</span>}
                </strong>
              </div>
              <strong className="model-cost">{amountOf(model)}</strong>
              <dl className="figures">
                <dt>{t('cost.tokens')}</dt>
                <dd>
                  <span>{t('app.pair', { label: t('cost.in'), value: format.tokens(model.inputTokens) })}</span>
                  <span>{t('app.pair', { label: t('cost.out'), value: format.tokens(model.outputTokens) })}</span>
                </dd>
                <dt>{t('cost.pricePerMillion')}</dt>
                <dd>
                  {model.price === null ? (
                    <span>{t('cost.unknown')}</span>
                  ) : model.source === 'free' ? (
                    <span>{t('cost.free')}</span>
                  ) : (
                    PRICE_FIELDS.map(({ key, label }) => (
                      <span key={key}>
                        {t('app.pair', { label: t(label), value: format.rate(model.price?.[key] ?? 0) })}
                      </span>
                    ))
                  )}
                </dd>
              </dl>
              {priceButton(model)}
            </li>
          ))}
        </ul>
      ) : (
        <div className="scroll">
          <table className="numbers models">
            <thead>
              <tr>
                <th scope="col" rowSpan={2}>
                  {t('cost.model')}
                </th>
                <th scope="colgroup" colSpan={2}>
                  {t('cost.tokens')}
                </th>
                <th scope="colgroup" colSpan={3}>
                  {t('cost.pricePerMillion')}
                </th>
                <th scope="col" rowSpan={2}>
                  {t('cost.amount')}
                </th>
                <td rowSpan={2} />
              </tr>
              <tr>
                <th scope="col">{t('cost.in')}</th>
                <th scope="col">{t('cost.out')}</th>
                <th scope="col">{t('cost.in')}</th>
                <th scope="col">{t('cost.cached')}</th>
                <th scope="col">{t('cost.out')}</th>
              </tr>
            </thead>
            <tbody>
              {cost.models.map((model) => (
                <tr key={`${model.provider}/${model.model}`}>
                  <th scope="row">
                    <span className="provider-name">{providerName(model.provider)}</span>
                    {model.model}
                    {model.source === 'own' && <span className="badge badge-mild">{t('cost.own')}</span>}
                  </th>
                  <td>{format.tokens(model.inputTokens)}</td>
                  <td>{format.tokens(model.outputTokens)}</td>
                  {model.price === null ? (
                    <td colSpan={3}>{t('cost.unknown')}</td>
                  ) : model.source === 'free' ? (
                    <td colSpan={3}>{t('cost.free')}</td>
                  ) : (
                    <>
                      <td>{format.rate(model.price.input)}</td>
                      <td>{format.rate(model.price.cachedInput)}</td>
                      <td>{format.rate(model.price.output)}</td>
                    </>
                  )}
                  <td>{amountOf(model)}</td>
                  <td>{priceButton(model)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cost.models.some((model) => model.price === null && model.inputTokens + model.outputTokens > 0) && (
        <p className="hint">{t('cost.unpriced')}</p>
      )}
      <p className="hint">
        {t('cost.estimate')}
        {cost.sources.map((source) => (
          <span key={source.provider} className="source">
            <a href={source.url} target="_blank" rel="noreferrer">
              {t('cost.source', { provider: providerName(source.provider), date: format.day(source.checked) })}
            </a>
          </span>
        ))}
      </p>

      {priced && (
        <PriceForm
          key={`${priced.provider}/${priced.model}`}
          model={priced}
          busy={busy}
          onSubmit={(price) => change(() => api.setPrice(priced.provider, priced.model, price))}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'budget' && (
        <BudgetForm
          budget={cost.budget}
          busy={busy}
          onSubmit={(budget) => change(() => api.setBudget(budget))}
          onClose={() => setOpen(null)}
        />
      )}
      <ErrorNote error={error} />
      {open === null && (
        <div className="actions">
          <Button disabled={busy} onClick={() => setOpen('budget')}>
            {t(cost.budget ? 'cost.changeBudget' : 'cost.setBudget')}
          </Button>
        </div>
      )}
      <Field label={t('cost.startDay')}>
        {(id) => (
          <select
            id={id}
            value={cost.period.startDay}
            disabled={busy}
            onChange={(event) => {
              const day = Number(event.target.value);
              void change(() => api.setStartDay(day));
            }}
          >
            {START_DAYS.map((day) => (
              <option key={day} value={day}>
                {format.dayOfMonth(day)}
              </option>
            ))}
          </select>
        )}
      </Field>
    </Part>
  );
}

const same = (model: CostModel, other: { provider: string; model: string }) =>
  model.provider === other.provider && model.model === other.model;

/** The budget of a period, and whether the characters rest once it is reached. */
function BudgetForm({
  budget,
  busy,
  onSubmit,
  onClose,
}: {
  budget: Budget | null;
  busy: boolean;
  onSubmit: (budget: Budget | null) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [amount, setAmount] = useState(budget ? String(budget.amount) : '');
  const [stop, setStop] = useState(budget?.stop ?? false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit({ amount: Number(amount), stop });
  };

  return (
    <form onSubmit={submit} className="stack panel">
      <h3>{t('cost.budgetTitle')}</h3>
      <Field label={t('cost.budgetAmount')}>
        {(id) => (
          <input
            id={id}
            type="number"
            inputMode="decimal"
            required
            min={0.01}
            max={MAX_BUDGET}
            step={0.01}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        )}
      </Field>
      <div className="choice">
        <label>
          <input type="checkbox" checked={stop} onChange={(event) => setStop(event.target.checked)} />
          {t('cost.budgetStop')}
        </label>
      </div>
      <div className="actions">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        {budget && (
          <Button disabled={busy} onClick={() => void onSubmit(null)}>
            {t('cost.removeBudget')}
          </Button>
        )}
        <Button onClick={onClose}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}

const PRICE_FIELDS: Array<{ key: keyof Price; label: TextKey }> = [
  { key: 'input', label: 'cost.in' },
  { key: 'cachedInput', label: 'cost.cached' },
  { key: 'output', label: 'cost.out' },
];

/** A price of the parents' own for one model, in US dollars per million tokens. */
function PriceForm({
  model,
  busy,
  onSubmit,
  onClose,
}: {
  model: CostModel;
  busy: boolean;
  onSubmit: (price: Price | null) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [values, setValues] = useState<Record<keyof Price, string>>({
    input: model.price ? String(model.price.input) : '',
    cachedInput: model.price ? String(model.price.cachedInput) : '',
    output: model.price ? String(model.price.output) : '',
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit({
      input: Number(values.input),
      cachedInput: Number(values.cachedInput),
      output: Number(values.output),
    });
  };

  return (
    <form onSubmit={submit} className="stack panel">
      <h3>{t('cost.priceTitle', { model: model.model })}</h3>
      {PRICE_FIELDS.map(({ key, label }) => (
        <Field key={key} label={t(label)} hint={t('cost.perMillion')}>
          {(id, hintId) => (
            <input
              id={id}
              aria-describedby={hintId}
              type="number"
              inputMode="decimal"
              required
              min={0}
              max={MAX_PRICE}
              step="any"
              value={values[key]}
              onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
            />
          )}
        </Field>
      ))}
      <div className="actions">
        <Button look="primary" type="submit" disabled={busy}>
          {t('app.save')}
        </Button>
        {model.source === 'own' && (
          <Button disabled={busy} onClick={() => void onSubmit(null)}>
            {t(model.shipped ? 'cost.shippedPrice' : 'cost.removePrice')}
          </Button>
        )}
        <Button onClick={onClose}>{t('app.cancel')}</Button>
      </div>
    </form>
  );
}
