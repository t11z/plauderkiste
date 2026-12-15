# Appendix A: Quest catalogue

Part of the [specification](../SPECIFICATION.md), section 8. The catalogue holds 25 quests in six types. Parents can disable types per child. Parentheses state what a quest secretly trains.

The quests were designed in German, the first test language. The German name is listed for reference. Identifiers are English.

## Common rules

- A quest is offered by a character in passing, never announced as a task.
- Completion after three to four contributions by the child that fit the topic meaningfully. Deviations are noted in the tables.
- Declining and ignoring have no consequences.
- **Host:** "any" means every character in the room can offer the quest, preferably one that the quest type suits (Appendix B). With a fixed host, the quest is only offered when that character, or its named substitute, is in the room.
- **Place:** quests that fit the backdrop the room plays in are drawn more often (Appendix E). No quest needs a particular place.
- **Native per language:** quests with rhymes, tongue twisters, magic spells or letter games are rewritten per language, not translated.

## Telling (volume and writing flow)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 1 | `school-day` | School day (Schultag) | What was the best thing today, and the worst? | any | only on school days from the afternoon |
| 2 | `weekend` | Weekend (Wochenende) | Tell us about the trip, the visit or the game. | any | Sundays and Mondays |
| 3 | `dream-catcher` | Dream catcher (Traumfänger) | Mimi collects dreams. What did you dream? | Mimi, substitute Luna | preferably in the morning |
| 4 | `my-animal` | My animal (Mein Tier) | Introduce your pet or your favourite animal. | any | uses facts from memory |

## Inventing (longer sentences)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 5 | `chain-story` | Chain story (Kettengeschichte) | The characters start, the child writes the next sentence, taking turns. | any, preferably Theo | four rounds |
| 6 | `fantasy-creature` | Fantasy creature (Fabelwesen) | Invent an animal with a name, looks, food and a superpower. | any, preferably Okto | four contributions, one per trait |
| 7 | `what-if` | What if (Was wäre wenn) | A day invisible, a day as a giant. | any, preferably Cap'n Knurr or Sputnik | the opening question varies |
| 8 | `naming` | Naming (Taufe) | Bolle's new cake or Knurr's ship needs a name. | any, the object matches the character | (capital letters) |

## Explaining (the child as the expert)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 9 | `explain-to-pixel` | Explain it to Pixel (Erklär's Pixel) | The robot does not understand brushing teeth; the child explains step by step. | Pixel | (sequence words), the everyday topic varies |
| 10 | `game-rules` | Rules of the game (Spielregeln) | How does your favourite game work? | any, preferably Zipp | |
| 11 | `reporter-flora` | Reporter Flora (Reporterin Flora) | An interview about the hobby stored in memory. | Flora | (specialist words), needs a matching fact |

## Word games (targeted keys and accuracy)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 12 | `packing-my-suitcase` | Packing my suitcase (Koffer packen) | Each round the whole list plus one new thing. | any, preferably Hugo | (repetition, growing length) |
| 13 | `letter-hunt` | Letter hunt (Buchstabenjagd) | An animal, a food and a name with a given letter. | any | adaptive: the letter is one of the child's weak keys |
| 14 | `word-chain` | Word chain (Wortkette) | The last letter starts the next word. | any, preferably Kiki | native per language |
| 15 | `magic-spell` | Magic spell (Zauberspruch) | The treasure chest only opens if the spell is exactly right. | any, preferably Quibbel or Cap'n Knurr | exact typing, (punctuation), measuring instrument |
| 16 | `tongue-twister` | Tongue twister (Zungenbrecher) | Who can type it without stumbling? | any, preferably Kiki | exact typing, measuring instrument, native per language |
| 17 | `riddle-time` | Riddle time (Rätselstunde) | The characters pose riddles, the child types the answer. | any, preferably Suri or Lotte | riddles come from the catalogue, not from the model |
| 18 | `number-robot` | Number robot (Rechenroboter) | Pixel asks for numbers, such as how many legs three dogs have. | Pixel | (number row) |
| 19 | `rhyme-time` | Rhyme time (Reimzeit) | What rhymes with mouse? Write two lines together. | any, preferably Nimbi | native per language |

## Together (reasoning and feeling)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 20 | `referee` | Referee (Schiedsrichter) | Two characters argue, say about pancakes with fish. Who is right, and why? | two characters in the room | ("because" sentences), the dispute matches the pair |
| 21 | `kind-words` | Kind words (Nette Worte) | A character does not dare to do something. Encourage it. | Mimi, substitute Funki | |
| 22 | `three-good-things` | Three good things (Drei gute Dinge) | What was nice today? | any | three contributions, preferably towards the end of the session |

## Planning and writing (structure and commas)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 23 | `plan-a-party` | Plan a party (Party planen) | Guest list, food and games. | any, preferably Hugo | (enumerations) |
| 24 | `message-in-a-bottle` | Message in a bottle (Flaschenpost) | A character from the room is away travelling. The child writes it a short letter; it answers in the next session. | any; Piko delivers if he is in the room | (salutation, closing), multi-day, only with at least four characters in the room, never to a character the parents excluded |
| 25 | `to-be-continued` | To be continued (Fortsetzung folgt) | A story with one chapter per day and an open ending. | any, preferably Theo | multi-day, at most five chapters |

## Implementation notes

- **Exact quests** (15, 16) carry their target text in the quest file. Comparison happens in code, character by character. Stars follow the special rule in section 8.3 of the specification.
- **Riddles** (17) and **arithmetic questions** (18) bring question and answer as data. The model only phrases the scene and invents no answers.
- **Adaptive quests** (13) receive their parameter from the server. The model learns the letter, not the measurement behind it.
- **Multi-day quests** (24, 25) store their state as an open thread in memory.
- **Time conditions** (1, 2, 3, 22) are weights, not hard locks, except where the question would otherwise make no sense.

## Format of a quest file

An abridged example. The final field names are settled in phase 4.

```yaml
id: letter-hunt
type: word-game
host: any
prefers: [kiki, hugo]
trains: [target-keys]
completion: { contributions: 3 }
params:
  letter: { source: weak-keys, fallback: [a, e, s, t] }
texts:
  en:
    offer: "Who can find an animal, a food and a name with {letter}?"
    direction: >
      The character takes turns with the child finding words with the letter {letter}.
      First an animal, then a food, then a name. Briefly praise each find.
  de:
    offer: "Wer findet ein Tier, ein Essen und einen Namen mit {letter}?"
    direction: >
      Die Figur sucht reihum mit dem Kind Wörter mit dem Buchstaben {letter}.
      Erst ein Tier, dann ein Essen, dann ein Name. Lobe jeden Fund kurz.
```
