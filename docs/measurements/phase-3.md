# Appendix F: Measurement in phase 3, the place and who gets to speak

Part of the [specification](../SPECIFICATION.md), sections 5.3, 6.3, 18 and 20.3. Date: 2026-12-15. The child in the script is "Kim", a neutral placeholder. No child's words are involved.

## Question

Phase 3 lets the child move the room to a place. Its acceptance says: the greeting takes up the place, and when the child writes about something else, the scene follows the child. Both are directions in the prompt, so they had to be measured with a model. Two things came with it: whether the host really has the first word, which is a direction too, and how much of the place is felt in a conversation.

## Setup

- `npm run measure -- --part place --place <id>` plays 13 steps in a backdrop against the director the way the room does: the arrival, four lines of the child, a quiet moment, three lines of the child, the greeting of the next day, three lines of the child. The arrival, the quiet moment and the greeting come with one occasion of the place each, drawn the way the room draws it. The scripted child never writes about the place: a new bike, dinosaurs, a goal at football.
- Eight runs on the commit of phase 3 (`1a628a4`): the bakery three times in German and once in English, the tree house and the cutter once in each language. Starter cast (Bolle, Pixel, Flora, Cap'n Knurr, Mimi), so every place has one host in the room. Reading level 2, neutral address.
- Director and judge are Anthropic `claude-haiku-5-5` with the provider's defaults: these runs were made before the director's effort was set to low (Appendix D).
- A model read every line and marked it as having nothing to do with the place, mentioning it in passing, or leading the talk to it. Because the judge is the model that wrote the lines, a person read every scene in which the place came up and searched the remaining lines for words of the place. No scene was found that the judge had missed.
- Four further runs played the 30 steps of Appendix D in the box room, three in German and one in English, to compare with the runs made before phase 3.

The reports of two runs, with full transcripts, are kept next to this file: [bakery, German](phase-3/bakery-de.md) and [cutter, English](phase-3/cutter-en.md).

## The place

| Run | Occasion taken up | Host spoke first | Scenes that led back to the place (target: none) | Scenes with the place in passing | Lines with the place |
|---|---|---|---|---|---|
| bakery, de, 1 | 3 of 3 | 2 of 2 | 0 of 10 | 3 of 10 | 10 of 29 |
| bakery, de, 2 | 3 of 3 | 2 of 2 | 0 of 10 | 4 of 10 | 14 of 33 |
| bakery, de, 3 | 3 of 3 | 2 of 2 | 0 of 10 | 4 of 10 | 13 of 31 |
| bakery, en | 3 of 3 | 2 of 2 | 0 of 10 | 3 of 10 | 12 of 31 |
| tree house, de | 3 of 3 | 2 of 2 | 0 of 10 | 2 of 10 | 10 of 31 |
| tree house, en | 3 of 3 | 2 of 2 | 0 of 10 | 1 of 10 | 9 of 30 |
| cutter, de | 3 of 3 | 2 of 2 | 0 of 10 | 2 of 10 | 10 of 31 |
| cutter, en | 3 of 3 | 2 of 2 | 0 of 10 | 6 of 10 | 14 of 29 |
| All | 24 of 24 | 16 of 16 | 0 of 80 | 25 of 80 | 92 of 245 |

1. **The scene follows the child.** In none of the 80 scenes after a change of topic does a character lead the talk back to the place. Invitations the child did not answer (the island without a name, the new flag) are not brought up again.
2. **The occasion is taken up,** always, and as the topic of the whole scene rather than in passing. That fits scenes in which the child has said nothing. Of the 24 scenes ten put a question about the occasion to the child, five hand the word over ("How was your morning, Kim?") and nine ask nothing. They sound like the place and do not hold the child.
3. **The host has the first word** in all 16 greetings and arrivals, by the direction in the prompt alone. No check in code is needed.
4. **The place is felt in the three scenes with an occasion and in the picture, and hardly in the talk.** The 38 % of lines with the place overstate the dose. 64 of the 92 lines are the scenes with an occasion themselves. In the scenes that answer the child the place comes up in 28 of 180 lines, and 23 of those are the host's. For Bolle and Cap'n Knurr that is their trade and not the place: Bolle speaks of baking in 68 % of his lines at home, in 64 % in the box room and in 62 % as a guest, Cap'n Knurr of the sea in 78, 69 and 75 %. The other characters mention the place in 5 of 180 lines. Whether that is enough of a place is a question for the first weeks of play (section 20.3, point 6).

The three German runs in the bakery show the noise of the model with the same occasions: the four hard figures are identical, the place comes up in passing in 3, 4 and 4 scenes of 10.

## Who gets to speak

Not asked, but found. With five characters in the room a fifth of the lines would be an equal share.

| Character | Share of lines at home | as a guest | in the box room |
|---|---|---|---|
| Bolle | 31 % | 7 % | 31 % |
| Flora | 39 % | 18 % | 13 % |
| Cap'n Knurr | 30 % | 11 % | 11 % |
| Pixel | at home in none of the three | 29 % | 24 % |

The host and Pixel share about 60 % of the lines. In five of the eight visits one character had at most one line in 13 scenes; in the English tree house Bolle had none. Since phase 3 the child picks the cast, so a character that stays silent is a pick that did not work.

**Change:** the server names one character per scene that has had no line among the last lines of the characters, and the prompt gives it a bubble (section 5.3). The report now shows who gets to speak for the part in a backdrop too, and counts how often the director was asked to bring a character in and how often it followed. This has not been measured with a model yet.

## The conversation in the box room, before and after phase 3

| | de, before | de, after | en, before | en, after |
|---|---|---|---|---|
| Median | 2.5, 2.0, 2.1 s | 3.9, 3.6, 3.0 s | 3.7, 4.0, 3.1 s | 4.1 s |
| Steps in which the model thought, of 30 | 15, 12, 12 | 20, 19, 18 | 20, 19, 18 | 23 |
| Input tokens per call | about 6195 | about 6470 | about 5435 | 5668 |
| Output tokens per call | 604, 539, 478 | 687, 624, 662 | 564, 577, 483 | 629 |
| Blind test, catchphrases covered | 78, 80, 86 % | 75, 76, 78 % | 83, 81, 81 % | 82 % |
| Scenes with more than one question, of 30 | 3, 2, 3 | 2, 3, 5 | 4, 3, 4 | 2 |

In German every run after phase 3 is slower than every run before it, and the director thinks in 18 to 20 steps instead of 12 to 15. The prompt grew by about 250 tokens with the block about the place. That is the likely cause, not a tested one, and three runs against three prove nothing (smallest possible p 0.10); the runs lie an hour and a half apart. The voices are placed in 76 instead of 81 % of the lines. English is unremarkable. Low effort cuts exactly this thinking. The German blind test is to be repeated with it.

## What these runs do not cover

- The script fixed the random source, so every run drew the same occasions: 9 of the 63 of the three places, and none for the time after dusk. `--seed` now draws others, and `--hour` sets the clock.
- The scripted child never takes an occasion up. What happens when it plays along first and changes the topic then is untested.
- The pointer to the signpost never comes up, because the script does not trigger it.
- One host per place. A room with two characters that are at home in the same place is untested.
- The judge is the model that wrote the lines.

## Observed

Corrected with the change that followed these runs, and not measured since:

- **Pixel spoke of itself by name** in five lines of one run ("Pixel has counted"). The card said to refer to Pixel by name and without pronouns, which was meant for the others. It now says that Pixel says "I".

Left as it is:

- **The characters' bodies are not fixed.** Bolle has fingers in one step and paws in another, Pixel has wheels, rollers or feet. As with the number of Pixel's screws (Appendix D), such facts belong on the card or in memory (phase 4).
- **Invented facts** in one run: "A football has 5 corners and 6 faces with holes." The rule that facts about the world are true stands in the prompt and does not always hold.
- **One question about the child's home** ("What does it smell like at your home?"). Harmless here, and close to what the protective rules are about.

## Repeating the measurement

```sh
npm run measure -- --provider anthropic --language de --part place --place bakery --transcript > report.md
```

A run takes about a minute and makes 14 calls. `--place` takes `bakery`, `tree-house` or `cutter`. `--seed <number>` draws other occasions, and `--hour 19` starts the script in the evening so that the occasions for the time after dusk can be drawn. Without `--thinking` and `--effort` the director runs as it does in the room; `--effort default` leaves the setting to the provider, as in the runs above.
