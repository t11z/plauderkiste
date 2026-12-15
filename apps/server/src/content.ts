import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CAST_MAX, CAST_MIN, type Character, LANGUAGES, type Language, PROVIDERS } from '@plauderkiste/shared';
import { z } from 'zod';

/**
 * Everything the application ships as data instead of code: persona cards, the starter cast and
 * the patterns that sort the providers' model lists (specification sections 6.2 and 13.3).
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
  /** For the character picker in the parent area. */
  intro: line,
});
export type PersonaText = z.infer<typeof personaTextSchema>;

const personaSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{1,30}$/),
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
  personas: ReadonlyMap<string, Persona>;
  starterCast: readonly string[];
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

export function loadContent(dir: string): Content {
  const personaDir = join(dir, 'personas');
  const personas = new Map<string, Persona>();
  for (const entry of readdirSync(personaDir).sort()) {
    if (!entry.endsWith('.json')) continue;
    const file = join(personaDir, entry);
    const persona = parse(personaSchema, file);
    if (`${persona.id}.json` !== entry) throw new Error(`${file} holds the character "${persona.id}".`);
    // English is the fallback wherever a card has not been written for the play language yet.
    if (!persona.texts.en) throw new Error(`${file} has no English text.`);
    personas.set(persona.id, persona);
  }
  const cast = parse(z.object({ starter: z.array(z.string()).min(CAST_MIN).max(CAST_MAX) }), join(dir, 'cast.json'));
  for (const id of cast.starter) {
    if (!personas.has(id)) throw new Error(`The starter cast names "${id}", but there is no such persona card.`);
  }
  return { personas, starterCast: cast.starter, models: parse(modelDataSchema, join(dir, 'models.json')) };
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
