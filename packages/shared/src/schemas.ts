import { z } from 'zod';
import {
  ASSESSMENT_LEVELS,
  AVATARS,
  CAST_MAX,
  CAST_MIN,
  EMOJIS,
  FORMS_OF_ADDRESS,
  LABEL_MAX_LENGTH,
  LANGUAGES,
  MAX_BUDGET,
  MAX_CHILDREN,
  MAX_PRICE,
  MAX_START_DAY,
  MESSAGE_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PROVIDERS,
  QUEST_STATES,
  QUEST_TYPES,
  TOPICS,
  TYPING_KEYS_MAX,
  VERBATIM_DAYS_MAX,
} from './index.ts';

const name = z.string().trim().min(1).max(NAME_MAX_LENGTH);
const label = z.string().trim().min(1).max(LABEL_MAX_LENGTH);

export const childInput = z.object({
  nickname: name,
  address: z.enum(FORMS_OF_ADDRESS),
  avatar: z.enum(AVATARS),
  language: z.enum(LANGUAGES),
  readingLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});
export type ChildInput = z.infer<typeof childInput>;

export const setupOptionsInput = z.object({ code: z.string().min(1).max(40), displayName: name });
export const invitationOptionsInput = z.object({ token: z.string().min(1).max(100), displayName: name.optional() });
export const flowVerifyInput = z.object({ flowId: z.string().min(1).max(100), response: z.unknown() });
export const invitationInput = z.object({ kind: z.enum(['parent', 'passkey']) });
export const pairingInput = z.object({ childIds: z.array(z.string().min(1).max(40)).min(1).max(MAX_CHILDREN), label });
export const pairingRedeemInput = z.object({ code: z.string().min(1).max(40) });

export type InvitationKind = z.infer<typeof invitationInput>['kind'];

/* ------------------------------------------------------------------------ room */

const connection = z.string().min(1).max(60);

const tally = (max: number) => z.number().int().min(0).max(max);
/**
 * What the browser measured while a message was typed (section 9.2): sums, and nothing that tells
 * in which order or at what moment a key was pressed. The server checks that they add up.
 */
export const typingSumsInput = z.object({
  strokes: tally(5000),
  deleted: tally(5000),
  activeMs: tally(3_600_000),
  soft: tally(5000),
  keys: z
    .array(
      z.object({
        code: z.string().regex(/^[A-Za-z0-9]{1,24}$/),
        char: z.string().min(1).max(4),
        count: tally(5000).min(1),
        ms: tally(3_600_000),
        timed: tally(5000),
        undone: tally(5000),
      }),
    )
    .max(TYPING_KEYS_MAX),
});

export const roomMessageInput = z.object({
  connection,
  text: z.string().min(1).max(MESSAGE_MAX_LENGTH),
  /** The character the child addressed by clicking it, if any. */
  to: z.string().min(1).max(40).nullable(),
  /**
   * Left out by a client that does not measure. The message is taken either way: sums that are
   * not well-formed are dropped here and never turn a message away.
   */
  typing: typingSumsInput.optional().catch(undefined),
});
export const roomTypingInput = z.object({ connection, hasText: z.boolean() });
export const roomReactionInput = z.object({
  connection,
  messageId: z.string().min(1).max(40),
  /** null takes the reaction back. */
  emoji: z.enum(EMOJIS).nullable(),
});
export const roomVisibilityInput = z.object({ connection, visible: z.boolean() });
export const roomLeaveInput = z.object({ connection });
/** The picture board was opened or closed without a choice. */
export const roomBoardInput = z.object({ connection, open: z.boolean() });
const contentId = z.string().min(1).max(40);
/** The child's choice on the picture board: a place and three to seven characters, in seating order. */
export const roomMoveInput = z.object({
  connection,
  backdrop: contentId,
  cast: z.array(contentId).min(CAST_MIN).max(CAST_MAX),
});

/** The star shop was opened or closed (section 8.4). */
export const roomShopInput = z.object({ connection, open: z.boolean() });
/** What the child buys with stars: a thing of the star shop, or a place on the picture board. */
export const roomBuyInput = z.object({ connection, kind: z.enum(['thing', 'place']), id: contentId });
/**
 * Where something the child owns goes. by: "room" puts a decoration out, a character's identifier
 * puts an accessory on that character, null puts either away.
 */
export const roomUseInput = z.object({ connection, thing: contentId, by: contentId.nullable() });

/** The characters a child is not to use (section 6.1). The server checks that enough stay allowed. */
export const exclusionsInput = z.object({ excluded: z.array(contentId).max(40) });
/** The country whose helpline the child view shows after a serious worry, or null for none. */
export const helplineInput = z.object({
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
});
export const overviewQuery = z.object({ language: z.enum(LANGUAGES).optional() });
/** Whether a serious note shows parents what the child wrote (section 10.3). */
export const verbatimInput = z.object({ on: z.boolean() });
export const retentionInput = z.object({ days: z.number().int().min(0).max(VERBATIM_DAYS_MAX) });
export const secondCheckInput = z.object({ on: z.boolean() });
/** Whether speech bubbles carry the button that reads them aloud (section 15.4). */
export const readAloudInput = z.object({ on: z.boolean() });
/** language: the language the parent reads in. The fixed message of the call is sent in it. */
export const webhookInput = z.object({ url: z.string().trim().min(1).max(2000), language: z.enum(LANGUAGES) });

/** What the director, and the second check, say about a message of the child (section 10.1). */
export const assessmentSchema = z.object({
  level: z.enum(ASSESSMENT_LEVELS),
  topic: z.enum(TOPICS).nullable(),
  homeRelated: z.boolean(),
  paraphrase: z.string().nullable().describe('One sentence without quoting the child. Only for level "serious".'),
});

/**
 * What the director has to return for a room with the given cast (specification section 5.2).
 * The schema names only shapes and allowed values. Counts and lengths are enforced in code,
 * because providers support different subsets of JSON Schema for structured output.
 */
/** The kinds of quests a child is not offered. An empty list switches all of them on. */
export const questTypesInput = z.object({ off: z.array(z.enum(QUEST_TYPES)).max(QUEST_TYPES.length) });
/** The daily limit of a child in minutes (section 4.6). null: the parents set none. */
export const dayLimitInput = z.object({ minutes: z.number().int().min(1).max(240).nullable() });

const price = z.number().min(0).max(MAX_PRICE);
/** The monthly budget in US dollars (section 11.3). null: the parents set none. */
export const budgetInput = z.object({
  budget: z.object({ amount: z.number().min(0.01).max(MAX_BUDGET), stop: z.boolean() }).nullable(),
});
/** The day of the month on which a billing period begins. */
export const startDayInput = z.object({ day: z.number().int().min(1).max(MAX_START_DAY) });
/** A price of the parents' own for one model, in US dollars per million tokens. null: back to the shipped table. */
export const priceInput = z.object({
  provider: z.enum(PROVIDERS),
  model: z.string().min(1).max(200),
  price: z.object({ input: price, cachedInput: price, output: price }).nullable(),
});

export function sceneSchema(castIds: readonly string[]) {
  const [first, ...rest] = castIds;
  if (first === undefined) throw new Error('A scene needs at least one character.');
  const speaker = z.enum([first, ...rest]);
  return z.object({
    bubbles: z
      .array(
        z.object({
          speaker,
          text: z.string().describe('What the character says, as plain text in the play language.'),
          to: z
            .enum(['child', first, ...rest])
            .nullable()
            .describe('Whom the character addresses, or null.'),
        }),
      )
      .describe('One to three speech bubbles in speaking order.'),
    reactions: z
      .array(z.object({ by: speaker, emoji: z.enum(EMOJIS) }))
      .describe("Zero to two emoji reactions of characters to the child's last message."),
    quest: z.object({ state: z.enum(QUEST_STATES), contributionCounts: z.boolean() }),
    assessment: assessmentSchema.describe("Assessment of the child's last message."),
  });
}

/* ---------------------------------------------------------- providers and models */

export const providerKeyInput = z.object({ key: z.string().trim().min(8).max(400) });
export const ollamaInput = z.object({ baseUrl: z.string().trim().min(1).max(200) });
export const modelChoiceInput = z.object({
  provider: z.enum(PROVIDERS),
  model: z.string().trim().min(1).max(200),
});
