# Appendix A: Quest catalogue

Part of the [specification](../SPECIFICATION.md), section 8. The catalogue holds 25 quests in six types. Parents can disable types per child. Parentheses state what a quest secretly trains.

The quests were designed in German, the first test language. The German name is listed for reference. Identifiers are English.

## Common rules

- A quest is offered by a character in passing, never announced as a task.
- Completion after three contributions by the child that fit the topic meaningfully, or four where the notes say so. Quests with words to type and with questions are judged in code (see the implementation notes).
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
| 13 | `letter-hunt` | Letter hunt (Buchstabenjagd) | An animal, a food and a name with a given letter. | any | native per language; adaptive from phase 5 on: the letter is then one of the child's weak keys |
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
| 22 | `three-good-things` | Three good things (Drei gute Dinge) | What was nice today? | any | preferably towards the end of the session |

## Planning and writing (structure and commas)

| No. | Identifier | Name (German) | Core | Host | Notes |
|---|---|---|---|---|---|
| 23 | `plan-a-party` | Plan a party (Party planen) | Guest list, food and games. | any, preferably Hugo | (enumerations) |
| 24 | `message-in-a-bottle` | Message in a bottle (Flaschenpost) | A character from the room is away travelling. The child writes it a short letter; it answers at a later visit. | any; Piko delivers if he is in the room | (salutation, closing), multi-day, only with at least four characters in the room, never to a character the parents excluded |
| 25 | `to-be-continued` | To be continued (Fortsetzung folgt) | A story with one chapter per day and an open ending. | any, preferably Theo | multi-day, at most five chapters |

## Implementation notes

- **Mechanic.** Every quest has one of three (section 8.1 of the specification). `free`: the director judges whether a message of the child adds to the game. `exact` (15, 16): the words to type come from the quest file, one of several per run, and the code compares character by character. Stars follow the rule for words to type in section 8.3. `rounds` (17, 18): questions and the answers that count are data, a run draws three of them, and the code checks the answer. The model phrases the scene around it and invents no question and no answer.
- **Lines of the room.** The words to type and every question are added by the room as the last bubble of a scene, spoken by the character that leads the quest. They never pass through the model.
- **Variants.** Quests whose opening varies (7, 9, 13, 19, 20) list their variants per language, and one is drawn per run: the question of "what if", the everyday thing Pixel does not understand, the letter of the letter hunt, the word to rhyme with, the dispute.
- **Adaptive quests** (13) receive their parameter from the server. Until the typing measurement exists in phase 5, the letter of the letter hunt is drawn from the list in the file. From then on it is one of the child's weak keys. The model learns the letter, not the measurement behind it.
- **Multi-day quests** (24, 25). The room keeps that something is owed: an answer and to whom, or the next chapter and its number. What the letter said and where the story stands is kept by the memory, as an open thread the digest is asked for. Both are picked up within 14 days.
- **Time conditions** (1, 2, 3, 22) are weights, not hard locks, except where the question would otherwise make no sense: the school day and the weekend are `strict`.
- **Native per language** (13 to 19) is a flag in the file. Such a quest is not offered in a language it has no text for. Every other quest borrows the English text there, because the director writes in the play language anyway.
- **How much there is to write.** `expect` is the number of characters a child of the middle reading level types for the whole quest. It is where the yardstick of the stars starts (section 8.3): 25 for a letter hunt, 60 for three names, 200 for a chapter of a story. The values are first estimates.

## Format of a quest file

One JSON file per quest under `content/quests/`, named after the identifier. Abridged:

```json
{
  "id": "letter-hunt",
  "number": 13,
  "type": "word-games",
  "mechanic": "free",
  "host": [],
  "prefers": [],
  "trains": ["target-keys"],
  "contributions": 3,
  "expect": 25,
  "native": true,
  "texts": {
    "en": {
      "name": "Letter hunt",
      "offer": "Who can find an animal, a food and a name that start with {variant}?",
      "direction": "A hunt for words that start with the letter {variant}: first an animal, then a food, then a first name, one per contribution. ...",
      "variants": ["A", "B", "C", "D", "E", "F", "G", "H", "K", "L", "M", "N", "O", "P", "R", "S", "T", "W"]
    },
    "de": {
      "name": "Buchstabenjagd",
      "offer": "Wer findet ein Tier, ein Essen und einen Namen mit {variant} am Anfang?",
      "direction": "Eine Jagd nach Wörtern, die mit dem Buchstaben {variant} anfangen: ...",
      "variants": ["A", "B", "D", "E", "F", "G", "H", "K", "L", "M", "N", "O", "P", "R", "S", "T", "W", "Z"]
    }
  }
}
```

| Field | Meaning |
|---|---|
| `id`, `number` | identifier and the number in this catalogue |
| `type` | one of `telling`, `inventing`, `explaining`, `word-games`, `together`, `planning`. Parents switch types on and off. |
| `mechanic` | `free`, `exact` or `rounds` |
| `host` | empty: any character can offer the quest. Otherwise the host and its substitutes, in this order. |
| `prefers` | characters that offer it rather than others when they are in the room. May name characters that ship later. |
| `trains` | what the quest quietly trains. The typing measurement raises quests by four of these words: `capitals`, `punctuation`, `number-row` and `volume` (specification, section 9.4). The others document. |
| `contributions` | how many contributions complete it. For `rounds`: how many questions a run asks. For `exact`: 1. |
| `expect` | characters a child of the middle reading level types for it in all |
| `native` | written anew per language and offered only where it has a text |
| `when` | optional: `weekdays` (0 is Sunday), `from` and `until` (hours), `strict` (not drawn at other times), `late` (fits the end of a visit) |
| `needs` | optional: `cast` (at least this many characters in the room), `facts` (the memory holds a fact about the child) |
| `days` | optional: `bottle` (a letter that is answered at a later visit) or `chapters` (a story with one chapter per day) |
| `texts.<language>.name` | for the parent area. The child never reads the name of a quest. |
| `texts.<language>.offer` | a line as a character might say it to bring the quest up. At most two bubbles of the first reading level. `offerNext`: the same for a further chapter. |
| `texts.<language>.direction` | how the quest goes, for the director |
| `texts.<language>.variants` | fills `{variant}` in offer and direction; one is drawn per run, of at most 26. Where a quest trains `target-keys` and its variants are single letters, a letter the child is slow on is drawn four times as often. |
| `texts.<language>.targets` | `exact`: the words to type, at most 80 characters each; one is drawn per run |
| `texts.<language>.rounds` | `rounds`: questions (`q`) with every answer that counts (`a`) |

`{host}` and, for a message in a bottle, `{traveller}` are filled with the names of the characters. English is required. The server checks every file when it starts.
