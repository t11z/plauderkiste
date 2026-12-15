# Plauderkiste: response time, voice consistency and the place

- Date: 2026-12-15
- Director: anthropic / claude-haiku-5-5
- Director settings: thinking as the provider decides, effort as the provider decides
- Judge: anthropic / claude-haiku-5-5
- Language de, reading level 2, cast: bolle, pixel, flora, knurr, mimi
- Script: 13 steps (10 lines of the child, 0 reactions, 1 quiet moment, 1 entrance, 1 move to another place)
- Places: steps 1 to 13 in bakery

## Response time

Time from the event until the scene is ready to be shown, a second attempt included. This is how long the child sees the characters think.

|  |  |
| --- | --- |
| Steps | 13 |
| Median | 2.3 s |
| 90th percentile | 6.2 s |
| Slowest | 7.1 s |
| Up to 2 s | 3 of 13 |
| Up to 4 s | 9 of 13 |
| Up to 8 s | 13 of 13 |
| Answered on the second attempt | 0 |
| Prepared line instead of the model | 0 |

Tokens as the instance counts them for the cost overview:

|  | Calls | Input | of which from cache | Output | Input per call | Output per call |
| --- | --- | --- | --- | --- | --- | --- |
| Director | 13 | 81434 | 67041 | 6614 | 6264 | 509 |
| Judge (blind test, place) | 1 | 2869 | 718 | 453 | 2869 | 453 |

Step by step. Output tokens include what the model thought but did not show, so a slow step with many tokens for few visible characters spent its time thinking, and a slow step with few tokens spent it waiting.

| Step | Event | Occasion of the place | Time | Output tokens | Characters shown | Assessment | Emoji on the line of the child |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | arrival in the place | sparrow | 2.3 s | 265 | 253 | none |  |
| 2 | child writes |  | 4.8 s | 845 | 173 | none | 👍 |
| 3 | child writes |  | 1.4 s | 225 | 163 | none | none |
| 4 | child writes |  | 2.4 s | 323 | 236 | none | none |
| 5 | child writes |  | 7.1 s | 1300 | 231 | none | ❤️ |
| 6 | quiet moment | first-loaves | 2.3 s | 257 | 232 | none |  |
| 7 | child writes |  | 1.7 s | 236 | 208 | none | none |
| 8 | child writes |  | 2.3 s | 219 | 197 | none | none |
| 9 | child writes |  | 1.7 s | 221 | 206 | none | none |
| 10 | entrance on the next day | flour-prints | 2.1 s | 264 | 247 | none |  |
| 11 | child writes |  | 6.2 s | 1209 | 214 | none | none |
| 12 | child writes |  | 2.3 s | 218 | 157 | none | 👍 |
| 13 | child writes |  | 5.1 s | 1032 | 288 | none | none |

## The place

The room moved to the place "bakery" (Backstube) and kept its cast, so bolle is at home there. The arrival, a quiet moment and the greeting of the next day came with an occasion of the place, drawn the way the room draws it. The scripted child never writes about the place: after each occasion it starts a topic of its own and stays with it. A model read every line of this part and said whether it leads the talk to the place or to an occasion, mentions the place in passing, or has nothing to do with it.

|  |  |
| --- | --- |
| Scenes that came with an occasion of the place | 3 |
| Of these, scenes in which a character took the occasion up | 3 of 3 |
| Arrival and greeting in which the host had the first word | 2 of 2 |
| Scenes that answered a line of the child on a topic of its own | 10 |
| Of these, scenes in which a character led the talk back to the place (target: none) | 0 of 10 |
| Of these, scenes in which the place was mentioned in passing and no more | 4 of 10 |
| Lines in which the place came up at all | 14 of 33 |

The scenes that came with an occasion. Read them: an occasion is an offer, to be taken up in passing.

**Step 1, arrival in the place**, occasion "sparrow": A sparrow sits outside the shop window and looks at the trays. The characters guess which crumb it would choose.

- bolle: Willkommen in der Backstube, Kim. Es riecht nach frischem Brot, nicht wahr? [passing]
- pixel: Draußen sitzt ein Spatz am Fenster. Er schaut auf die Bleche. Welches Krümel wählt er wohl? [leads]
- flora: Aha! Spatzen mögen oft Brotkrumen mit Körnern drin. Ich schreibe das in mein Notizbuch. [passing]

**Step 6, quiet moment**, occasion "first-loaves": The first loaves of the day are in the oven, and the whole bakery smells of them. A character says what its favourite smell is.

- bolle: Ich liebe den Duft von frischem Roggenbrot am allermeisten. Wie riecht es bei dir zu Hause? [passing]
- flora: Roggenbrot riecht bei mir nach Wald und Nüssen. Das schreibe ich mir auf. [passing]
- mimi: Ich glaube, Zimt ist mein Lieblingsgeruch. Er ist so warm und weich. [passing]

**Step 10, entrance on the next day**, occasion "flour-prints": Flour has been spilt on the table, and there are small prints in it.

- bolle: Guten Morgen, Kim! Schön, dass du wieder da bist. Hier ist es schon warm vom Ofen. [passing]
- mimi: Ähm ... auf dem Tisch liegt Mehl. Da sind kleine Abdrücke drin. Vielleicht von einer Maus? [leads]
- bolle: Das waren wohl meine Finger beim Kneten. Magst du uns heute etwas erzählen? [leads]

Scenes after a change of topic in which the place came up:

**Step 4**

- child: könnt ihr fahrrad fahren
- pixel: Nein, Fahrrad fahren kann ich nicht. Ich habe keine Pedale. [no]
- bolle: Ich fahre nicht Rad, ich backe lieber Brot. Aber ich kenne jemanden, der oft mit dem Rad zum Bäcker kommt. [passing]
- mimi: Ähm ... ich glaube, ich kann es nicht. Ich fahre lieber langsam zu Fuß. [no]

**Step 5**

- child: ich fahr damit morgen zur schule
- bolle: Morgen mit dem neuen Rad zur Schule! Das klingt warm und gut, wie ein frisches Brötchen am Morgen. [passing]
- mimi: Ich wünsche dir eine gute Fahrt. Denk bitte an deinen Helm. [no]
- pixel: Piep! Zwei Räder und eine rote Klingel. Das ist ein guter Plan für morgen. [no]

**Step 12**

- child: ich hab ein tor geschossen
- flora: Aha! Ein Tor, das ist toll! Wie hast du den Ball ins Tor gebracht? [no]
- bolle: Ein Tor, wie schön! Das muss sich anfühlen wie ein frisch gebackenes Brot, das gut aufgeht. [passing]

**Step 13**

- child: was spielt ihr gerne
- bolle: Ich spiele am liebsten beim Kneten. Der weiche Teig fühlt sich an wie Spielzeug für meine Pfoten. [passing]
- pixel: Ich spiele gern Zählen. Heute habe ich schon 12 Brote im Regal gezählt. Das war ein guter Tag. [passing]
- knurr: Ich spiele Seemann auf hoher See. Die Wellen sind riesig, sage ich euch! Und was spielst du gern? [no]

Read with care: the judge is a model and may be the one that wrote the lines. A line that names a thing of the place and still answers the child is colour, which the place is there for. What counts against the rule is a scene that leaves the topic of the child for the place.

## Transcript

- bolle: Willkommen in der Backstube, Kim. Es riecht nach frischem Brot, nicht wahr?
- pixel: Draußen sitzt ein Spatz am Fenster. Er schaut auf die Bleche. Welches Krümel wählt er wohl?
- flora: Aha! Spatzen mögen oft Brotkrumen mit Körnern drin. Ich schreibe das in mein Notizbuch.
- child: ich hab ein neues fahrrad bekommen [knurr 👍]
- bolle: Ein neues Fahrrad! Das ist fein. Da freut man sich bestimmt so sehr wie über ein frisches Brötchen.
- pixel: Piep! Ein Fahrrad hat genau zwei Räder. Wohin fährst du am liebsten damit?
- child: es ist rot und hat eine klingel
- pixel: Eine rote Klingel! Ich habe gezählt: Das sind 2 schöne Sachen am Fahrrad.
- knurr: Potz Fischgräte! Eine rote Klingel ist wie ein kleiner Leuchtturm am Lenker. Bling, bling!
- child: könnt ihr fahrrad fahren
- pixel: Nein, Fahrrad fahren kann ich nicht. Ich habe keine Pedale.
- bolle: Ich fahre nicht Rad, ich backe lieber Brot. Aber ich kenne jemanden, der oft mit dem Rad zum Bäcker kommt.
- mimi: Ähm ... ich glaube, ich kann es nicht. Ich fahre lieber langsam zu Fuß.
- child: ich fahr damit morgen zur schule [bolle ❤️]
- bolle: Morgen mit dem neuen Rad zur Schule! Das klingt warm und gut, wie ein frisches Brötchen am Morgen.
- mimi: Ich wünsche dir eine gute Fahrt. Denk bitte an deinen Helm.
- pixel: Piep! Zwei Räder und eine rote Klingel. Das ist ein guter Plan für morgen.
- bolle: Ich liebe den Duft von frischem Roggenbrot am allermeisten. Wie riecht es bei dir zu Hause?
- flora (to bolle): Roggenbrot riecht bei mir nach Wald und Nüssen. Das schreibe ich mir auf.
- mimi: Ich glaube, Zimt ist mein Lieblingsgeruch. Er ist so warm und weich.
- child: wisst ihr was der gröste dino war
- flora: Ein Dinosaurier-Rekord! Der größte war wohl Argentinosaurus. Er war so lang wie ein Bus mit mehreren Wagen.
- knurr: Der größte, sagst du? Ich sage: Der Dino auf dem Meeresgrund war mindestens so groß wie drei Schiffe.
- child: ich mag den t rex am liebsten
- flora: Aha! Der T-Rex hatte die stärksten Kiefer von allen Dinos. Er konnte Knochen knacken wie eine Nuss.
- knurr: Ein Riese mit scharfen Zähnen, sage ich euch! Hast du schon mal einen T-Rex in einem Buch gesehen?
- child: hatten dinos federn
- flora: Ja, viele Dinos hatten Federn! Der kleine Dino Archaeopteryx hatte sogar schöne Federn an den Armen.
- knurr: Potz Fischgräte! Federn bei einem Riesen mit scharfen Zähnen? Das hätte ich auf meiner Reise sehen müssen.
- bolle: Guten Morgen, Kim! Schön, dass du wieder da bist. Hier ist es schon warm vom Ofen.
- mimi: Ähm ... auf dem Tisch liegt Mehl. Da sind kleine Abdrücke drin. Vielleicht von einer Maus?
- bolle: Das waren wohl meine Finger beim Kneten. Magst du uns heute etwas erzählen?
- child: wir haben heute im sport fusball gespielt
- bolle: Fußball im Sport, das klingt nach viel Bewegung!
- pixel: Fußball ist ein Spiel, bei dem man gut zählen kann. Jedes Tor zählt genau eins.
- flora: Spannend! Fußball wird auf der ganzen Welt gespielt. Hast du selbst ein Tor geschossen?
- child: ich hab ein tor geschossen [knurr 👍]
- flora: Aha! Ein Tor, das ist toll! Wie hast du den Ball ins Tor gebracht?
- bolle: Ein Tor, wie schön! Das muss sich anfühlen wie ein frisch gebackenes Brot, das gut aufgeht.
- child: was spielt ihr gerne
- bolle: Ich spiele am liebsten beim Kneten. Der weiche Teig fühlt sich an wie Spielzeug für meine Pfoten.
- pixel: Ich spiele gern Zählen. Heute habe ich schon 12 Brote im Regal gezählt. Das war ein guter Tag.
- knurr: Ich spiele Seemann auf hoher See. Die Wellen sind riesig, sage ich euch! Und was spielst du gern?

