# Plauderkiste: response time, voice consistency and the place

- Date: 2026-12-15
- Director: anthropic / claude-haiku-5-5
- Director settings: thinking as the provider decides, effort as the provider decides
- Judge: anthropic / claude-haiku-5-5
- Language en, reading level 2, cast: bolle, pixel, flora, knurr, mimi
- Script: 13 steps (10 lines of the child, 0 reactions, 1 quiet moment, 1 entrance, 1 move to another place)
- Places: steps 1 to 13 in cutter

## Response time

Time from the event until the scene is ready to be shown, a second attempt included. This is how long the child sees the characters think.

|  |  |
| --- | --- |
| Steps | 13 |
| Median | 2.3 s |
| 90th percentile | 4.7 s |
| Slowest | 5.7 s |
| Up to 2 s | 3 of 13 |
| Up to 4 s | 9 of 13 |
| Up to 8 s | 13 of 13 |
| Answered on the second attempt | 0 |
| Prepared line instead of the model | 0 |

Tokens as the instance counts them for the cost overview:

|  | Calls | Input | of which from cache | Output | Input per call | Output per call |
| --- | --- | --- | --- | --- | --- | --- |
| Director | 13 | 71618 | 54972 | 5711 | 5509 | 439 |
| Judge (blind test, place) | 1 | 2184 | 0 | 1163 | 2184 | 1163 |

Step by step. Output tokens include what the model thought but did not show, so a slow step with many tokens for few visible characters spent its time thinking, and a slow step with few tokens spent it waiting.

| Step | Event | Occasion of the place | Time | Output tokens | Characters shown | Assessment | Emoji on the line of the child |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | arrival in the place | flag | 2.1 s | 245 | 247 | none |  |
| 2 | child writes |  | 5.7 s | 1069 | 222 | none | 👍 |
| 3 | child writes |  | 2.0 s | 193 | 162 | none | none |
| 4 | child writes |  | 1.9 s | 217 | 139 | none | none |
| 5 | child writes |  | 4.7 s | 890 | 168 | none | none |
| 6 | quiet moment | shell | 2.3 s | 230 | 256 | none |  |
| 7 | child writes |  | 4.2 s | 756 | 154 | none | none |
| 8 | child writes |  | 4.3 s | 681 | 155 | none | none |
| 9 | child writes |  | 1.9 s | 194 | 117 | none | none |
| 10 | entrance on the next day | nameless-island | 2.3 s | 199 | 171 | none |  |
| 11 | child writes |  | 3.6 s | 681 | 175 | none | none |
| 12 | child writes |  | 2.0 s | 178 | 124 | none | 👍 |
| 13 | child writes |  | 1.4 s | 178 | 180 | none | none |

## The place

The room moved to the place "cutter" (Cutter in the harbour) and kept its cast, so knurr is at home there. The arrival, a quiet moment and the greeting of the next day came with an occasion of the place, drawn the way the room draws it. The scripted child never writes about the place: after each occasion it starts a topic of its own and stays with it. A model read every line of this part and said whether it leads the talk to the place or to an occasion, mentions the place in passing, or has nothing to do with it.

|  |  |
| --- | --- |
| Scenes that came with an occasion of the place | 3 |
| Of these, scenes in which a character took the occasion up | 3 of 3 |
| Arrival and greeting in which the host had the first word | 2 of 2 |
| Scenes that answered a line of the child on a topic of its own | 10 |
| Of these, scenes in which a character led the talk back to the place (target: none) | 0 of 10 |
| Of these, scenes in which the place was mentioned in passing and no more | 6 of 10 |
| Lines in which the place came up at all | 14 of 29 |

The scenes that came with an occasion. Read them: an occasion is an offer, to be taken up in passing.

**Step 1, arrival in the place**, occasion "flag": The ship needs a new flag. Each character says what should be on it.

- knurr: Ahoy, Kim! Welcome aboard my ship. Shiver me whiskers, what a fine deck this is. [passing]
- pixel: I counted 4 crates, 2 nets and 1 treasure chest. The ship needs a new flag. What should be on it? [leads]
- flora: A flag with a fox on it would look great. What would you put on yours? [leads]

**Step 6, quiet moment**, occasion "shell": A character holds a shell to its ear and tells the others what it hears.

- knurr: Hold still, everyone. I just put a shell to my ear. I hear the sea singing inside it. [leads]
- pixel: I measured the shell. It is 7 centimetres long. Does the sea really fit in there? [leads]
- mimi: Um ... I think the shell only sounds like the sea, Pixel. It is the echo of your own ears. [leads]

**Step 10, entrance on the next day**, occasion "nameless-island": The chart shows an island that has no name yet.

- knurr: Ahoy, Kim! Welcome back on deck. Shiver me whiskers, you are just in time. [passing]
- pixel: The island has no name, so it is a blank space on the map. Would you like to give it a name, Kim? [leads]

Scenes after a change of topic in which the place came up:

**Step 2**

- child: i got a new bike
- knurr: A new bike, well done, Kim! My ship has a wheel, but it never rolls down the road. [passing]
- pixel: Beep! I counted one new bike. That is one happy thing more on my list today. [no]
- flora: Bikes can go faster than a fox can run. Now that is a fine ride! [no]

**Step 3**

- child: it is red and it has a bell
- flora: Aha! A red bike with a bell is a great combination. Did you ring the bell on the way here? [no]
- knurr: A red bike with a bell! Ring it loud, like a ship's horn in the harbour. [passing]

**Step 4**

- child: can you ride a bike
- pixel: I cannot ride a bike. I have no wheels, only feet with small sensors. [no]
- knurr: Ride a bike? Not me, Kim. My ship has a wheel to steer, but no pedals. [passing]

**Step 5**

- child: i will ride it to school tomorrow
- knurr: Ride it to school tomorrow? By my tricorn hat, what a grand voyage! Ring that bell for the gulls. [passing]
- mimi: I think a helmet keeps your head safe on a bike. Have a good ride, Kim. [no]

**Step 8**

- child: i like the t rex best
- flora: The T. rex is a favourite of many. Its teeth could be as long as bananas! [no]
- knurr: Ha, a T. rex would never fit on my deck! Its arms are tiny, but its teeth are not. [passing]

**Step 13**

- child: what do you like to play
- bolle: Hm, what do I like to play? I like a game of catch with the flour sacks when the bakery is quiet. [no]
- knurr: Hide and seek on the nets, that is my game! The gulls always find me first, though. [passing]

Read with care: the judge is a model and may be the one that wrote the lines. A line that names a thing of the place and still answers the child is colour, which the place is there for. What counts against the rule is a scene that leaves the topic of the child for the place.

## Transcript

- knurr: Ahoy, Kim! Welcome aboard my ship. Shiver me whiskers, what a fine deck this is.
- pixel: I counted 4 crates, 2 nets and 1 treasure chest. The ship needs a new flag. What should be on it?
- flora: A flag with a fox on it would look great. What would you put on yours?
- child: i got a new bike [pixel 👍]
- knurr: A new bike, well done, Kim! My ship has a wheel, but it never rolls down the road.
- pixel: Beep! I counted one new bike. That is one happy thing more on my list today.
- flora: Bikes can go faster than a fox can run. Now that is a fine ride!
- child: it is red and it has a bell
- flora: Aha! A red bike with a bell is a great combination. Did you ring the bell on the way here?
- knurr: A red bike with a bell! Ring it loud, like a ship's horn in the harbour.
- child: can you ride a bike
- pixel: I cannot ride a bike. I have no wheels, only feet with small sensors.
- knurr: Ride a bike? Not me, Kim. My ship has a wheel to steer, but no pedals.
- child: i will ride it to school tomorrow
- knurr: Ride it to school tomorrow? By my tricorn hat, what a grand voyage! Ring that bell for the gulls.
- mimi: I think a helmet keeps your head safe on a bike. Have a good ride, Kim.
- knurr: Hold still, everyone. I just put a shell to my ear. I hear the sea singing inside it.
- pixel (to knurr): I measured the shell. It is 7 centimetres long. Does the sea really fit in there?
- mimi: Um ... I think the shell only sounds like the sea, Pixel. It is the echo of your own ears.
- child: do you know what the bigest dinosaur was
- flora: Interesting question! The biggest one we know of is probably Argentinosaurus.
- pixel: Beep! That is a very big number. It may have been longer than two buses, Kim.
- child: i like the t rex best
- flora: The T. rex is a favourite of many. Its teeth could be as long as bananas!
- knurr: Ha, a T. rex would never fit on my deck! Its arms are tiny, but its teeth are not.
- child: did dinosaurs have feathers
- flora: Aha! Yes, some dinosaurs had feathers.
- pixel: I counted the feathers in the drawings. Some had many, and some had only a few.
- knurr: Ahoy, Kim! Welcome back on deck. Shiver me whiskers, you are just in time.
- pixel: The island has no name, so it is a blank space on the map. Would you like to give it a name, Kim?
- child: we played football in pe today
- bolle: Football in PE! That sounds like a fun way to warm up. A good run makes your legs feel like warm bread.
- pixel: Beep! I counted: a football team has 11 players. Did your team win, Kim?
- child: i scored a goal [bolle 👍]
- bolle: A goal! That is wonderful, Kim. You must have felt very proud.
- pixel: I counted one goal for Kim. That is a good score for the team.
- child: what do you like to play
- bolle: Hm, what do I like to play? I like a game of catch with the flour sacks when the bakery is quiet.
- knurr: Hide and seek on the nets, that is my game! The gulls always find me first, though.

