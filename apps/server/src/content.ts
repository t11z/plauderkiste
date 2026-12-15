import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CAST_MAX,
  CAST_MIN,
  type Character,
  LANGUAGES,
  type Language,
  type Place,
  PROVIDERS,
} from '@plauderkiste/shared';
import { z } from 'zod';

/**
 * Everything the application ships as data instead of code: persona cards, backdrops, the starter
 * cast and the patterns that sort the providers' model lists (specification sections 6.2, 6.3 and 13.3).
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
  voice: z.object({ pitch: z.number().min(60).max(2000), pace: z.number().min(0.5).max(2), timbre: z.string() }),
  questTypes: z.array(z.string()).max(6),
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
  /** Who is at home here. The first of them that is in the room is the host. Names characters that ship later, too. */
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
  /** Helplines for children by country code, sorted by it. */
  helplines: ReadonlyMap<string, HelplineEntry>;
  models: Record<(typeof PROVIDERS)[number], ModelRules>;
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

  return {
    personas,
    starterCast: start.starter,
    backdrops,
    starterBackdrop: first.id,
    helplines: loadHelplines(join(dir, 'helplines')),
    models: parse(modelDataSchema, join(dir, 'models.json')),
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

export function characterOf(persona: Persona, language: Language): Character {
  const { text } = personaText(persona, language);
  return { id: persona.id, name: text.displayName ?? persona.name, role: text.role, rig: persona.rig };
}

/** The name of a place in the play language, or in English while it has not been translated. */
export function backdropName(backdrop: Backdrop, language: Language): string {
  const name = backdrop.names[language] ?? backdrop.names.en;
  if (!name) throw new Error(`The backdrop "${backdrop.id}" has no English name.`);
  return name;
}

export function placeOf(backdrop: Backdrop, language: Language): Place {
  return { id: backdrop.id, name: backdropName(backdrop, language), art: backdrop.art, price: backdrop.price };
}
