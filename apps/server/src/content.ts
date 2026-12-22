import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CAST_MAX,
  CAST_MIN,
  type Character,
  DECOR_SPOTS,
  IN_THE_ROOM,
  LANGUAGES,
  type Language,
  type Place,
  PROVIDERS,
  QUEST_TYPES,
  READING,
  type Thing,
  TIMBRES,
  WEAR_SLOTS,
} from '@plauderkiste/shared';
import { z } from 'zod';

/**
 * Everything the application ships as data instead of code: persona cards, backdrops, quests, the
 * starter cast and the patterns that sort the providers' model lists (specification sections 6.2,
 * 6.3, 8.5 and 13.3).
 */

const line = z.string().trim().min(1).max(400);

const personaTextSchema = z.object({
  /** Name with a title where the language has one, for example "Cap'n Knurr". */
  displayName: z.string().trim().min(1).max(40).optional(),
  role: z.string().trim().min(1).max(60),
  personality: line,
  manner: line,
  quirk: line,
  /**
   * The fixed words of the quirk, without punctuation: "Beep", not "Beep!". The room rations them
   * (specification section 5.5). Empty for a character whose quirk is no fixed word.
   */
  catchphrases: z.array(z.string().trim().min(2).max(40)).max(3).default([]),
  /** Style samples for the director. They are never to be used verbatim. */
  examples: z.array(line).min(2).max(3),
  /** Said by the character itself when the model delivers nothing usable. */
  fallbacks: z.array(z.string().trim().min(1).max(140)).min(2).max(4),
  /** For the list of characters in the parent area. */
  intro: line,
});
export type PersonaText = z.infer<typeof personaTextSchema>;

const contentId = z.string().regex(/^[a-z][a-z0-9-]{1,30}$/);

const personaSchema = z.object({
  id: contentId,
  /** The number in Appendix B. It orders the picture board and decides who fills up a room that got too small. */
  number: z.int().min(1).max(99),
  /** The same in every language. */
  name: z.string().trim().min(1).max(24),
  species: z.string().trim().min(1).max(30),
  /** Grammatical gender. Neutral characters are referred to by name, without pronouns. */
  gender: z.enum(['f', 'm', 'n']),
  rig: z.string().regex(/^[a-z][a-z0-9-]{1,30}$/),
  /** For the babble voice produced in the browser: base pitch in hertz, relative pace, timbre. */
  voice: z.object({ pitch: z.number().min(60).max(2000), pace: z.number().min(0.5).max(2), timbre: z.enum(TIMBRES) }),
  /** The kinds of quests that suit the character. It offers those rather than others (Appendix B). */
  questTypes: z.array(z.enum(QUEST_TYPES)).max(6),
  texts: z.partialRecord(z.enum(LANGUAGES), personaTextSchema),
});
export type Persona = z.infer<typeof personaSchema>;

const occasionSchema = z.object({
  id: contentId,
  /** Left out for an occasion that fits at any time. after-dusk: from six in the evening to six in the morning. */
  when: z.enum(['day', 'after-dusk']).optional(),
  /** One line for the director, in English like the rule block. */
  text: z.string().trim().min(10).max(200),
});
export type Occasion = z.infer<typeof occasionSchema>;

const backdropSchema = z.object({
  id: contentId,
  /** The number in Appendix E. It orders the picture board. */
  number: z.int().min(1).max(99),
  /** Who is at home here. The first of them that is in the room is the host. An id without a persona card is tolerated. */
  home: z.array(contentId).max(6),
  /** Price in stars. 0 for a place that is free. */
  price: z.int().min(0).max(999),
  /** Which drawing the child view uses. */
  art: contentId,
  /** Where the view of the sky sits in the drawing. */
  sky: z.enum(['window', 'hatch', 'porthole', 'open']),
  /** Quests that are drawn more often here (Appendix A). */
  quests: z.array(z.string()).max(8),
  /** What the child reads on the picture board. */
  names: z.partialRecord(z.enum(LANGUAGES), z.string().trim().min(1).max(40)),
  /** Two or three sentences for the director, in English. */
  description: z.string().trim().min(20).max(400),
  occasions: z.array(occasionSchema).min(3).max(40),
});
export type Backdrop = z.infer<typeof backdropSchema>;

/**
 * How a quest is carried through. free: the director judges whether a message of the child adds to
 * it. exact: the child types given words, and the code compares. rounds: questions with their
 * answers come from the file, and the code checks the answer.
 */
export const QUEST_MECHANICS = ['free', 'exact', 'rounds'] as const;

const questTextSchema = z.object({
  /** For the parent area. The child never reads the name of a quest. */
  name: z.string().trim().min(1).max(40),
  /** A line as a character might say it to bring the quest up. The director puts it in the character's own words. */
  offer: z.string().trim().min(10).max(220),
  /** The same for a story in chapters once it has begun: how a character brings up the next chapter. */
  offerNext: z.string().trim().min(10).max(220).optional(),
  /** How the quest goes, for the director. */
  direction: z.string().trim().min(20).max(600),
  /** One is drawn per run and fills {variant}: the question of "what if", the letter of the letter hunt. */
  variants: z.array(z.string().trim().min(1).max(120)).max(26).default([]),
  /** Mechanic "exact": the words to type. One is drawn per run. They fit into a bubble of the first reading level. */
  targets: z.array(z.string().trim().min(8).max(80)).max(12).default([]),
  /** Mechanic "rounds": questions, each with every answer that counts as right. */
  rounds: z
    .array(
      z.object({
        q: z.string().trim().min(5).max(80),
        a: z.array(z.string().trim().min(1).max(30)).min(1).max(6),
      }),
    )
    .max(30)
    .default([]),
});
export type QuestText = z.infer<typeof questTextSchema>;

const hour = z.int().min(0).max(23);
const questSchema = z.object({
  id: contentId,
  /** The number in Appendix A. */
  number: z.int().min(1).max(99),
  type: z.enum(QUEST_TYPES),
  mechanic: z.enum(QUEST_MECHANICS),
  /** Empty: any character can offer it. Otherwise the host and its substitutes, in this order. */
  host: z.array(contentId).max(3),
  /** Characters that offer it rather than others when they are in the room. Names characters that ship later, too. */
  prefers: z.array(contentId).max(4),
  /** What the quest quietly trains. For the documentation and for the coupling with the typing measurement. */
  trains: z.array(z.string().trim().min(1).max(30)).max(3),
  /** How many contributions of the child complete it. For "rounds": how many questions. For "exact": 1. */
  contributions: z.int().min(1).max(5),
  /** Characters a child of the middle reading level types for it in all: where the yardstick of the stars starts. */
  expect: z.int().min(5).max(600),
  /** Rhymes and letter games are written anew per language. Such a quest is not offered in a language it has no text for. */
  native: z.boolean().default(false),
  when: z
    .object({
      /** 0 is Sunday. */
      weekdays: z.array(z.int().min(0).max(6)).min(1).optional(),
      from: hour.optional(),
      until: hour.optional(),
      /** Outside these times the quest makes no sense and is not drawn. Otherwise the times only weigh. */
      strict: z.boolean().default(false),
      /** Fits better towards the end of a session. */
      late: z.boolean().default(false),
    })
    .optional(),
  needs: z
    .object({
      cast: z.int().min(CAST_MIN).max(CAST_MAX).optional(),
      /** The memory holds at least one fact about the child. */
      facts: z.boolean().optional(),
    })
    .optional(),
  /** Quests that reach beyond a day: a letter that is answered at the next visit, a story in chapters. */
  days: z.enum(['bottle', 'chapters']).optional(),
  texts: z.partialRecord(z.enum(LANGUAGES), questTextSchema),
});
export type Quest = z.infer<typeof questSchema>;

/**
 * Something stars can be spent on (specification section 8.4): decoration for the room, an
 * accessory for a character, or a sticker for the album. The drawing ships with the child view and
 * is found by the identifier.
 */
const thingBase = z.object({
  id: contentId,
  /** Price in stars. Nothing in the shop is free: what costs nothing would not be a choice. */
  price: z.int().min(1).max(99),
  /** What the child reads under the picture. */
  names: z.partialRecord(z.enum(LANGUAGES), z.string().trim().min(1).max(30)),
});
const thingSchema = z.discriminatedUnion('kind', [
  thingBase.extend({ kind: z.literal('decoration'), spot: z.enum(DECOR_SPOTS) }),
  thingBase.extend({ kind: z.literal('accessory'), slot: z.enum(WEAR_SLOTS) }),
  thingBase.extend({ kind: z.literal('sticker') }),
]);
export type ShopThing = z.infer<typeof thingSchema>;
const shopSchema = z.object({ things: z.array(thingSchema).max(200) });

/**
 * A helpline for children in one country (specification section 10.5). Only entries that were
 * checked against the source are shipped, and each says where and when it was checked.
 */
const helplineSchema = z.object({
  /** ISO 3166-1 alpha-2 in capitals. The file is named after it in small letters. */
  country: z.string().regex(/^[A-Z]{2}$/),
  name: z.string().trim().min(1).max(60),
  /** As it is printed for children to dial. */
  number: z.string().regex(/^[0-9][0-9 .-]{1,18}[0-9]$/),
  source: z.url(),
  /** The day name and number were last checked against the source. */
  verified: z.iso.date(),
});
export type HelplineEntry = z.infer<typeof helplineSchema>;

const patterns = z.array(z.string()).refine((list) => list.every(isPattern), 'invalid regular expression');
const modelRulesSchema = z.object({
  /** The provider's own page about use by minors. */
  termsUrl: z.url().nullable(),
  /** A model is offered if it matches one of these (or the list is empty) and none of the exclusions. */
  include: patterns,
  exclude: patterns,
  /** The small, fast class that is preselected. */
  recommended: patterns,
});
export type ModelRules = z.infer<typeof modelRulesSchema>;
const modelDataSchema = z.record(z.enum(PROVIDERS), modelRulesSchema);

const amount = z.number().min(0);
const priceListSchema = z.object({
  /** The provider's own page with its prices, and the day the list was last checked against it. */
  source: z.url().nullable(),
  checked: z.iso.date().nullable(),
  /** A provider that runs on the household's own machine, or the demo: its models cost nothing. */
  free: z.boolean(),
  /**
   * US dollars per million tokens. The first entry whose pattern matches the model's identifier
   * counts. Patterns are anchored at both ends, so that a model nobody has priced yet stays
   * unknown instead of inheriting the price of a model with a similar name.
   */
  prices: z.array(
    z.object({
      match: z.string().refine(isPattern, 'invalid regular expression'),
      input: amount,
      cachedInput: amount,
      output: amount,
    }),
  ),
});
export type PriceList = z.infer<typeof priceListSchema>;
const priceDataSchema = z.record(z.enum(PROVIDERS), priceListSchema);

function isPattern(source: string): boolean {
  try {
    new RegExp(source);
    return true;
  } catch {
    return false;
  }
}

export type Content = {
  /** In the order of Appendix B. */
  personas: ReadonlyMap<string, Persona>;
  starterCast: readonly string[];
  /** In the order of Appendix E. */
  backdrops: ReadonlyMap<string, Backdrop>;
  /** Where a room plays until the child has chosen a place. */
  starterBackdrop: string;
  /** In the order of Appendix A. Empty in a content folder without quests. */
  quests: ReadonlyMap<string, Quest>;
  /** What the star shop offers, in the order of its shelves. Empty in a content folder without a shop. */
  things: ReadonlyMap<string, ShopThing>;
  /** Helplines for children by country code, sorted by it. */
  helplines: ReadonlyMap<string, HelplineEntry>;
  models: Record<(typeof PROVIDERS)[number], ModelRules>;
  /** The price table of this release (section 11.3). */
  prices: Record<(typeof PROVIDERS)[number], PriceList>;
};

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${file}: ${error instanceof Error ? error.message : error}`);
  }
}

function parse<T>(schema: z.ZodType<T>, file: string): T {
  const result = schema.safeParse(readJson(file));
  if (!result.success) throw new Error(`${file} is not valid: ${z.prettifyError(result.error)}`);
  return result.data;
}

/** Reads every file of a folder, checks that each is named after its identifier and sorts by number. */
function loadAll<T extends { id: string; number: number }>(folder: string, schema: z.ZodType<T>): Map<string, T> {
  const items: T[] = [];
  for (const entry of readdirSync(folder).sort()) {
    if (!entry.endsWith('.json')) continue;
    const file = join(folder, entry);
    const item = parse(schema, file);
    if (`${item.id}.json` !== entry) throw new Error(`${file} holds "${item.id}".`);
    const twin = items.find((other) => other.number === item.number);
    if (twin) throw new Error(`${file} has the number ${item.number}, which "${twin.id}" has already.`);
    items.push(item);
  }
  items.sort((a, b) => a.number - b.number);
  return new Map(items.map((item) => [item.id, item]));
}

/** What a quest file promises is checked when the server starts, not when a child is in the middle of the quest. */
/**
 * An offer as the bubbles it takes when it is said word for word: whole sentences, packed into
 * bubbles a child at the slowest reading level can take in. The built-in model of the demo mode
 * says offers this way, and the catalogue is checked against it.
 */
export function offerBubbles(offer: string): string[] {
  const limit = READING[1].bubbleChars;
  // A sentence ends where a full stop, a question mark or an exclamation mark is followed by a space.
  const sentences = offer.split(/(?<=[.!?])\s+/).filter((sentence) => sentence !== '');
  const bubbles: string[] = [];
  for (const sentence of sentences) {
    const last = bubbles.at(-1);
    if (last !== undefined && last.length + 1 + sentence.length <= limit)
      bubbles[bubbles.length - 1] = `${last} ${sentence}`;
    else bubbles.push(sentence);
  }
  return bubbles;
}

/** Stands in for the longest name of a character when the length of an offer is checked. */
const LONG_NAME = "Käpt'n Knurr";

function checkQuest(quest: Quest): void {
  if (!quest.texts.en) throw new Error(`The quest "${quest.id}" has no English text.`);
  for (const [language, text] of Object.entries(quest.texts)) {
    const where = `The quest "${quest.id}" (${language})`;
    const uses = (mark: string) => text.offer.includes(mark) || text.direction.includes(mark);
    if (uses('{variant}') !== text.variants.length > 0)
      throw new Error(`${where} must have variants exactly if it uses {variant}.`);
    if (uses('{traveller}') && quest.days !== 'bottle') throw new Error(`${where} uses {traveller} without a bottle.`);
    if (quest.mechanic === 'exact' && text.targets.length === 0) throw new Error(`${where} has no words to type.`);
    if (quest.mechanic === 'rounds' && text.rounds.length < quest.contributions)
      throw new Error(`${where} has fewer questions than a run asks.`);
    // An offer is said in passing: two bubbles of the slowest reading level at most, whatever it is filled with.
    for (const offer of [text.offer, ...(text.offerNext === undefined ? [] : [text.offerNext])]) {
      for (const variant of text.variants.length > 0 ? text.variants : ['']) {
        const said = offer
          .replaceAll('{variant}', variant)
          .replaceAll('{host}', LONG_NAME)
          .replaceAll('{traveller}', LONG_NAME);
        const bubbles = offerBubbles(said);
        if (bubbles.length > READING[1].maxBubbles || bubbles.some((bubble) => bubble.length > READING[1].bubbleChars))
          throw new Error(`${where} has an offer that does not fit into two short bubbles: "${said}"`);
      }
    }
  }
  if (quest.mechanic === 'exact' && quest.contributions !== 1)
    throw new Error(`The quest "${quest.id}" is typed exactly, so it has one contribution.`);
}

/** A content folder without helplines is complete: the card then points to trusted people only. */
function loadHelplines(folder: string): Map<string, HelplineEntry> {
  const entries: HelplineEntry[] = [];
  for (const entry of existsSync(folder) ? readdirSync(folder).sort() : []) {
    if (!entry.endsWith('.json')) continue;
    const file = join(folder, entry);
    const helpline = parse(helplineSchema, file);
    if (`${helpline.country.toLowerCase()}.json` !== entry) throw new Error(`${file} holds "${helpline.country}".`);
    entries.push(helpline);
  }
  return new Map(entries.map((helpline) => [helpline.country, helpline]));
}

/** A content folder without a shop is complete: stars are then collected and buy nothing. */
function loadThings(file: string): Map<string, ShopThing> {
  const things = existsSync(file) ? parse(shopSchema, file).things : [];
  const byId = new Map<string, ShopThing>();
  for (const thing of things) {
    if (byId.has(thing.id)) throw new Error(`${file} names "${thing.id}" twice.`);
    if (!thing.names.en) throw new Error(`The thing "${thing.id}" in ${file} has no English name.`);
    byId.set(thing.id, thing);
  }
  return byId;
}

const startSchema = z.object({
  starter: z.array(z.string()).min(CAST_MIN).max(CAST_MAX),
  /** Where the first visit plays. */
  backdrop: z.string(),
});

export function loadContent(dir: string): Content {
  const personas = loadAll(join(dir, 'personas'), personaSchema);
  for (const persona of personas.values()) {
    // English is the fallback wherever a card has not been written for the play language yet.
    if (!persona.texts.en) throw new Error(`The persona card "${persona.id}" has no English text.`);
    // That word says of a decoration that it is out in the room (specification section 8.4).
    if (persona.id === IN_THE_ROOM) throw new Error(`No persona card can be called "${IN_THE_ROOM}".`);
  }
  const start = parse(startSchema, join(dir, 'cast.json'));
  for (const id of start.starter) {
    if (!personas.has(id)) throw new Error(`The starter cast names "${id}", but there is no such persona card.`);
  }

  const backdrops = loadAll(join(dir, 'backdrops'), backdropSchema);
  const homes = new Map<string, string>();
  for (const backdrop of backdrops.values()) {
    if (!backdrop.names.en) throw new Error(`The backdrop "${backdrop.id}" has no English name.`);
    const ids = backdrop.occasions.map((occasion) => occasion.id);
    if (new Set(ids).size !== ids.length) throw new Error(`The backdrop "${backdrop.id}" names an occasion twice.`);
    for (const id of backdrop.home) {
      const other = homes.get(id);
      // Every character is at home in exactly one place (specification section 6.3).
      if (other) throw new Error(`"${id}" is at home in "${other}" and in "${backdrop.id}".`);
      homes.set(id, backdrop.id);
    }
  }
  const first = backdrops.get(start.backdrop);
  if (!first) throw new Error(`The first visit plays in "${start.backdrop}", but there is no such backdrop.`);
  if (first.price > 0) throw new Error(`The backdrop of the first visit, "${first.id}", must be free.`);

  const questFolder = join(dir, 'quests');
  const quests = existsSync(questFolder) ? loadAll(questFolder, questSchema) : new Map<string, Quest>();
  for (const quest of quests.values()) checkQuest(quest);
  if (quests.size > 0) {
    for (const backdrop of backdrops.values()) {
      const unknown = backdrop.quests.find((id) => !quests.has(id));
      if (unknown) throw new Error(`The backdrop "${backdrop.id}" names the quest "${unknown}", which does not exist.`);
    }
  }

  return {
    personas,
    starterCast: start.starter,
    backdrops,
    quests,
    starterBackdrop: first.id,
    things: loadThings(join(dir, 'shop.json')),
    helplines: loadHelplines(join(dir, 'helplines')),
    models: parse(modelDataSchema, join(dir, 'models.json')),
    prices: parse(priceDataSchema, join(dir, 'prices.json')),
  };
}

/** The card text in the play language, or in English while the card has not been written for it. */
export function personaText(persona: Persona, language: Language): { text: PersonaText; language: Language } {
  const own = persona.texts[language];
  if (own) return { text: own, language };
  const english = persona.texts.en;
  if (!english) throw new Error(`Persona "${persona.id}" has no English text.`);
  return { text: english, language: 'en' };
}

/**
 * The text of a quest in the play language. A quest the director carries alone can borrow the
 * English text, because the director writes in the play language anyway. Words the child reads or
 * types as they stand cannot be borrowed: such a quest has no text in that language, and is not offered.
 */
export function questText(quest: Quest, language: Language): QuestText | null {
  const own = quest.texts[language];
  if (own) return own;
  if (quest.native || quest.mechanic !== 'free') return null;
  return quest.texts.en ?? null;
}

export function characterOf(persona: Persona, language: Language): Character {
  const { text } = personaText(persona, language);
  return {
    id: persona.id,
    name: text.displayName ?? persona.name,
    role: text.role,
    rig: persona.rig,
    voice: persona.voice,
  };
}

/** The name of a place in the play language, or in English while it has not been translated. */
export function backdropName(backdrop: Backdrop, language: Language): string {
  const name = backdrop.names[language] ?? backdrop.names.en;
  if (!name) throw new Error(`The backdrop "${backdrop.id}" has no English name.`);
  return name;
}

/** bought: the child opened the place with stars. A place that costs nothing is open to everyone. */
export function placeOf(backdrop: Backdrop, language: Language, bought = false): Place {
  return {
    id: backdrop.id,
    name: backdropName(backdrop, language),
    art: backdrop.art,
    price: backdrop.price,
    open: backdrop.price === 0 || bought,
  };
}

/** A thing of the star shop with its name in the play language, or in English while it has not been translated. */
export function thingOf(thing: ShopThing, language: Language): Thing {
  const name = thing.names[language] ?? thing.names.en;
  if (!name) throw new Error(`The thing "${thing.id}" has no English name.`);
  const base = { id: thing.id, name, price: thing.price };
  if (thing.kind === 'decoration') return { ...base, kind: thing.kind, spot: thing.spot };
  if (thing.kind === 'accessory') return { ...base, kind: thing.kind, slot: thing.slot };
  return { ...base, kind: thing.kind };
}
