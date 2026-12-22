import {
  BUDGET_WARNING,
  type Budget,
  type BudgetState,
  type CostModel,
  type CostOverview,
  type ModelChoice,
  type Price,
  type PriceSource,
  USAGE_TASKS,
  type UsageTask,
} from '@plauderkiste/shared';
import type { Content } from './content.ts';
import type { Db } from './db.ts';
import * as rooms from './room-store.ts';

/**
 * The cost overview (specification section 11.3). The server counts tokens per call; this turns
 * them into an estimate in US dollars with the price table of the release and the prices the
 * parents entered. Amounts are worked out when they are read, with the prices of that moment.
 */

type Prices = Content['prices'];

const DAY = 24 * 60 * 60_000;
/** The projection looks at the use of this many days. */
export const AVERAGE_DAYS = 14;

/* -------------------------------------------------------------------- settings */

const BUDGET = 'cost.budget';
const START_DAY = 'cost.start_day';
const OWN_PRICES = 'cost.prices';

export const budget = (db: Db): Budget | null => rooms.getSetting<Budget>(db, BUDGET);

export function setBudget(db: Db, value: Budget | null): void {
  if (value === null) rooms.deleteSetting(db, BUDGET);
  else rooms.setSetting(db, BUDGET, value);
}

/** The day of the month on which a period begins. The calendar month unless the parents say otherwise. */
export const startDay = (db: Db): number => rooms.getSetting<number>(db, START_DAY) ?? 1;

export function setStartDay(db: Db, day: number): void {
  if (day === 1) rooms.deleteSetting(db, START_DAY);
  else rooms.setSetting(db, START_DAY, day);
}

const ownPrices = (db: Db): Record<string, Price> => rooms.getSetting<Record<string, Price>>(db, OWN_PRICES) ?? {};
const priceKey = (provider: string, model: string) => `${provider}/${model}`;

/** A price of the parents' own for one model. null: the shipped table counts again. */
export function setOwnPrice(db: Db, provider: string, model: string, price: Price | null): void {
  const own = ownPrices(db);
  if (price === null) delete own[priceKey(provider, model)];
  else own[priceKey(provider, model)] = price;
  if (Object.keys(own).length === 0) rooms.deleteSetting(db, OWN_PRICES);
  else rooms.setSetting(db, OWN_PRICES, own);
}

/* ---------------------------------------------------------------------- periods */

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Calendar days are counted in UTC, where no day is 23 or 25 hours long. */
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const shiftDay = (day: string, by: number) => isoDay(dayMs(day) + by * DAY);
/** How many days the second day lies after the first. */
const daysBetween = (first: string, second: string) => Math.round((dayMs(second) - dayMs(first)) / DAY);

/** First and last day of the period that holds a day, for periods that begin on startDay of every month. */
export function periodOf(day: string, start: number): { start: string; end: string } {
  const date = new Date(dayMs(day));
  const back = date.getUTCDate() >= start ? 0 : 1;
  const first = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - back, start);
  const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - back + 1, start);
  return { start: isoDay(first), end: isoDay(next - DAY) };
}

/* ----------------------------------------------------------------------- prices */

const FREE: Price = { input: 0, cachedInput: 0, output: 0 };

export function priceOf(
  prices: Prices,
  own: Record<string, Price>,
  provider: string,
  model: string,
): { source: PriceSource; price: Price | null; shipped: Price | null } {
  const list = (prices as Record<string, Prices[keyof Prices] | undefined>)[provider];
  if (list?.free) return { source: 'free', price: FREE, shipped: null };
  const entry = list?.prices.find((candidate) => new RegExp(candidate.match).test(model));
  const shipped = entry ? { input: entry.input, cachedInput: entry.cachedInput, output: entry.output } : null;
  const mine = own[priceKey(provider, model)];
  if (mine) return { source: 'own', price: mine, shipped };
  return shipped ? { source: 'shipped', price: shipped, shipped } : { source: 'unknown', price: null, shipped: null };
}

type Tokens = { input: number; cached: number; output: number };

/**
 * Cached input is part of the input and costs less. What a provider charges extra for writing its
 * cache is not counted: the room's fixed part is written once per session, which stays below one
 * percent of what the session costs.
 */
function amount(price: Price, tokens: Tokens): number {
  const fresh = Math.max(0, tokens.input - tokens.cached);
  return (fresh * price.input + tokens.cached * price.cachedInput + tokens.output * price.output) / 1_000_000;
}

/* ------------------------------------------------------------------------ usage */

type UsageRow = Tokens & { childId: string; task: string; provider: string; model: string };

function usageBetween(db: Db, first: string, last: string): UsageRow[] {
  return db
    .prepare(
      `SELECT child_id AS childId, task, provider, model, SUM(input_tokens) AS input,
              SUM(cached_input_tokens) AS cached, SUM(output_tokens) AS output
       FROM usage WHERE day >= ? AND day <= ? GROUP BY child_id, task, provider, model`,
    )
    .all(first, last) as UsageRow[];
}

/** What the rows cost. Rows of a model without a price count nothing. */
function costOf(rows: UsageRow[], prices: Prices, own: Record<string, Price>): number {
  let sum = 0;
  for (const row of rows) {
    const { price } = priceOf(prices, own, row.provider, row.model);
    if (price) sum += amount(price, row);
  }
  return sum;
}

/** What the running period has cost so far. */
export function spent(db: Db, prices: Prices, now: number): number {
  const today = rooms.localDay(now);
  return costOf(usageBetween(db, periodOf(today, startDay(db)).start, today), prices, ownPrices(db));
}

/** A local model and the demo that plays while no model is chosen cost nothing, whatever they are asked. */
function costsNothing(prices: Prices, current: ModelChoice | null): boolean {
  return current !== null && prices[current.provider]?.free === true;
}

/**
 * The budget is reached and the parents asked for a stop (section 11.3): the rooms sleep until the
 * next period begins, the budget is raised or the stop is switched off. A stop saves nothing while
 * the model in use costs nothing, so it does not hold then.
 *
 * current: the model in use. Left out, the answer is the one for a model that costs something.
 */
export function stopped(db: Db, prices: Prices, now: number, current: ModelChoice | null = null): boolean {
  const limit = budget(db);
  if (!limit?.stop || costsNothing(prices, current)) return false;
  return spent(db, prices, now) >= limit.amount;
}

function stateOf(limit: Budget | null, soFar: number): BudgetState {
  if (limit === null) return 'none';
  if (soFar >= limit.amount) return 'reached';
  return soFar >= limit.amount * BUDGET_WARNING ? 'warning' : 'ok';
}

/**
 * current: the model in use. Unless it is free, it is listed even before its first call, so that
 * parents can give a model nobody has priced a price before it runs up tokens that count for nothing.
 */
export function costOverview(db: Db, prices: Prices, now: number, current: ModelChoice | null = null): CostOverview {
  const today = rooms.localDay(now);
  const start = startDay(db);
  const period = periodOf(today, start);
  const own = ownPrices(db);
  const rows = usageBetween(db, period.start, today);

  const byChild = new Map<string, number>();
  const byTask = new Map<string, number>();
  const models = new Map<string, CostModel>();
  const modelOf = (provider: string, model: string): CostModel => {
    const key = priceKey(provider, model);
    let entry = models.get(key);
    if (!entry) {
      const { source, price, shipped } = priceOf(prices, own, provider, model);
      entry = {
        provider,
        model,
        source,
        price,
        shipped,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        cost: price ? 0 : null,
      };
      models.set(key, entry);
    }
    return entry;
  };
  let soFar = 0;
  for (const row of rows) {
    const entry = modelOf(row.provider, row.model);
    entry.inputTokens += row.input;
    entry.cachedInputTokens += row.cached;
    entry.outputTokens += row.output;
    if (!entry.price) continue;
    const cost = amount(entry.price, row);
    entry.cost = (entry.cost ?? 0) + cost;
    soFar += cost;
    byChild.set(row.childId, (byChild.get(row.childId) ?? 0) + cost);
    byTask.set(row.task, (byTask.get(row.task) ?? 0) + cost);
  }
  const free = costsNothing(prices, current);
  if (current && !free) modelOf(current.provider, current.model);

  const limit = budget(db);
  const state = stateOf(limit, soFar);
  const halted = state === 'reached' && limit?.stop === true && !free;

  // The use of the last two weeks, or of the days since the first call if that was more recent.
  const firstUse = (db.prepare('SELECT MIN(day) AS day FROM usage').get() as { day: string | null }).day;
  const span = firstUse === null ? 0 : Math.min(AVERAGE_DAYS, daysBetween(firstUse, today) + 1);
  const recent = span > 0 ? costOf(usageBetween(db, shiftDay(today, 1 - span), today), prices, own) : 0;
  // Today is under way and counts as spent already, so the days still to come begin tomorrow.
  const remaining = daysBetween(today, period.end);
  const projected = halted || span === 0 ? soFar : soFar + (recent / span) * remaining;

  const tokens = (entry: CostModel) => entry.inputTokens + entry.outputTokens;
  const listed = [...models.values()].sort((a, b) => {
    if ((a.cost === null) !== (b.cost === null)) return a.cost === null ? 1 : -1;
    return (b.cost ?? 0) - (a.cost ?? 0) || tokens(b) - tokens(a) || a.model.localeCompare(b.model);
  });
  const providers = new Set(listed.map((entry) => entry.provider));

  return {
    period: { ...period, startDay: start },
    soFar,
    projected,
    byChild: [...byChild.entries()]
      .map(([childId, cost]) => ({ childId: childId === '' ? null : childId, cost }))
      .sort((a, b) => b.cost - a.cost),
    byTask: USAGE_TASKS.filter((task) => byTask.has(task)).map((task: UsageTask) => ({
      task,
      cost: byTask.get(task) ?? 0,
    })),
    models: listed,
    budget: limit,
    state,
    stopped: halted,
    sources: Object.entries(prices).flatMap(([provider, list]) =>
      providers.has(provider) && list.source && list.checked
        ? [{ provider, url: list.source, checked: list.checked }]
        : [],
    ),
  };
}
