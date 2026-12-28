/**
 * The cost overview of the parent area (specification section 11.3). Every amount is an estimate
 * in US dollars: tokens the provider reported, times a price per million tokens.
 */

/** What a model call was for. Usage is counted by it. */
export const USAGE_TASKS = ['dialogue', 'check', 'summary', 'test'] as const;
export type UsageTask = (typeof USAGE_TASKS)[number];

/** US dollars per million tokens. cachedInput: input the provider served from its prompt cache. */
export type Price = { input: number; cachedInput: number; output: number };

/**
 * Where the price of a model comes from. shipped: the table of this release. own: the parents
 * entered it. free: a local model or the demo. unknown: nobody knows it, so its tokens are in no amount.
 */
export type PriceSource = 'shipped' | 'own' | 'free' | 'unknown';

/** A model that was used in the period, with what it used and what that is estimated to cost. */
export type CostModel = {
  provider: string;
  model: string;
  source: PriceSource;
  /** The price the estimate uses. null while it is unknown. */
  price: Price | null;
  /** What the shipped table says, so that parents see what a price of their own replaces. */
  shipped: Price | null;
  /** All input, the cached part included. */
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  /** null while the price is unknown. */
  cost: number | null;
};

/** The warning comes at this share of the budget. */
export const BUDGET_WARNING = 0.8;
export const MAX_BUDGET = 10_000;
/** A period can begin on any day that every month has. */
export const MAX_START_DAY = 28;
export const MAX_PRICE = 10_000;

/** stop: once the budget is reached the characters rest until the next period begins. */
export type Budget = { amount: number; stop: boolean };

/** none: no budget is set. reached: the period's cost is at or above it. */
export type BudgetState = 'none' | 'ok' | 'warning' | 'reached';

export type CostOverview = {
  /** First and last day of the running period, as local calendar days (YYYY-MM-DD). */
  period: { start: string; end: string; startDay: number };
  /** What the period has cost up to now. */
  soFar: number;
  /** What it will probably have cost at its end if the use stays the same. */
  projected: number;
  /** childId null: profiles that were deleted, and calls that belong to no child. */
  byChild: Array<{ childId: string | null; cost: number }>;
  byTask: Array<{ task: UsageTask; cost: number }>;
  /** Every model used in the period, the most expensive first, those without a price last. */
  models: CostModel[];
  budget: Budget | null;
  state: BudgetState;
  /** The budget is reached and stops the rooms right now. */
  stopped: boolean;
  /** The provider pages the shipped prices come from, and the day they were last checked. */
  sources: Array<{ provider: string; url: string; checked: string }>;
};

/** Why a room is asleep: today's time is used up, or the budget of the period is (sections 4.6 and 11.3). */
export type SleepReason = 'day' | 'budget';
