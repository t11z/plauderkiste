# Plauderkiste

A room full of computer characters that children between six and ten write with. The characters answer, talk to each other, remember things and offer small tasks. Along the way the child learns to type on a keyboard, without it ever looking like an exercise.

"Plauderkiste" is German for "chatterbox".

## Status

Implementation proceeds in six phases ([specification, section 19](docs/SPECIFICATION.md#19-implementation-phases)). Five are in place:

1. **Skeleton with sign-in.** An instance can be set up, parents sign in with passkeys, create child profiles and pair devices.
2. **Room with director.** A child opens the room and talks with five characters: speech bubbles that fill word by word, reactions, a history, addressing one character. Parents connect a language model in the parent area; without one the room runs in a demo mode with prepared answers.

3. **Backdrops and cast.** From the second visit on a signpost stands in the room. It opens a picture board on which the child picks a place and seats three to seven characters. Four places are free: box room, bakery, tree house, cutter in the harbour. The characters take up the place when they greet and in quiet moments, and follow the child as soon as the child writes about something else. Parents can exclude characters per child.

4. **Memory, protection, quests and stars.** When a visit ends, one model call writes down what the characters should still know: a short summary, lasting facts about the child, what is still open. The next greeting takes it up. Parents can reset a child's memory. When the director assesses a message as a serious worry, the room shows a calm card that points to trusted grown-ups and, where parents have set their country, to a checked child helpline (16 countries so far). Without a model the room remembers only where the child was last.

   Now and then a character suggests a small game from a catalogue of 25: telling about the day, inventing a creature, a riddle, a magic spell to type letter by letter. The child can take it up, say no or simply go on talking. A finished game brings one to three stars, measured against the child's own level and never against anyone else's, and the stars are counted on the child's picture. Parents can switch kinds of games off per child. The demo mode plays the games too.

   The child's own picture with its stars opens the star shop: thirty things for one to ten stars. Decoration goes into the room and is there in every place, a character can be given something to wear, and stickers go into an album. What is taken is kept. Nothing runs out, and no character talks about stars or prices.

5. **Typing measurement, parent area, cost.** The browser sums up what the keyboard did per message, the server keeps sums per week and key, and what a child goes around on the keyboard shifts which small games come up. Parents open a report per child: an overview, the notes about worries with a pointer for the conversation, the typing progress as a trend over half a year with a picture of the keyboard, and one line per visit that names topics and never quotes. What a child wrote is shown for a serious worry only if the parents switch that on, and never for a worry about the home. Parents set a daily limit, the time per child and day: three minutes before it runs out the characters wind down, then the room sleeps until the next day, and parents can give 15 minutes more. The cost overview prices the tokens of the running billing period with a table that ships with the release, projects them to the end of the period, splits them by child and by task, and takes a budget that warns and, if the parents ask for it, lets the characters rest until the next period. It is an estimate; the provider's invoice is what counts. Three settings complete the phase. Parents can let a second model call read every message of a child for worries, beside the one that writes the scene. They can enter an address, for example of a notification service they host themselves, that is called when a serious note is stored; the call says that a note is waiting and nothing else. And they choose how long the wording of the conversations is kept, from ninety days down to the end of the visit.

Phase 6 has begun with the sound. The room has tones for sending, bubbles, reactions and stars, every character babbles in a voice of its own while its bubble fills, and three characters have recorded sounds for greeting, laughing, amazement, thinking, cheering and comforting. A button in the room switches the sound of the device off. Where the device has a voice of its own for the play language, a bubble can be read aloud; parents can take that button away.

Four more places can be opened on the picture board for 40 stars each: a workshop with a half-built machine, a reading corner, an observatory whose dome opens after dusk, and a garden.

Fifteen more characters can be seated, so that all twenty are there: Luna the owl, Zipp the squirrel, Okto the octopus, Gigi the giraffe, Hugo the hamster, Suri the meerkat, Bodo the beaver, Nimbi the sheep, Funki the little dragon, Theo the tortoise, Kiki the parrot, Sputnik the dog in a space suit, Lotte the penguin, Piko the hedgehog and Quibbel the frog. French is written as the third language after German and English: interface, characters, quests and names. Spanish, Portuguese, Italian, Russian and Turkish can be chosen for the room already and are written in the same phase; until then their characters speak the language from English cards. Every language but German is marked as not proofread where a parent chooses it. The quests and the star shop have been played with the demo mode only, not yet with a language model.

- [Specification](docs/SPECIFICATION.md)
- [Appendix A: Quest catalogue](docs/appendix/quests.md)
- [Appendix B: Characters](docs/appendix/characters.md)
- [Appendix C: Orchestration spike](docs/spikes/orchestration.md)
- [Appendix D: Measurement in phase 2](docs/measurements/phase-2.md)
- [Appendix E: Backdrops](docs/appendix/backdrops.md)
- [Appendix F: Measurement in phase 3](docs/measurements/phase-3.md)

## Key points

- Three to seven characters out of 20 shipped ones, in comic speech bubbles, with reactions and a history
- Hidden typing training with optional quests and stars
- Parent area with typing progress, conversation topics rather than content, flags for sensitive topics and a cost overview
- Sign-in exclusively with passkeys
- Eight languages: German, English, French, Spanish, Portuguese, Russian, Turkish, Italian
- Self-hosted as a single Docker container, with Anthropic, OpenAI, Google or a local model through Ollama
- No telemetry, no external requests from the browser

## Running it

You need Docker with Compose. Until the first release is published, the image is built from this repository.

### Try it on one machine

```sh
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d --build
docker compose logs plauderkiste
```

The log shows a setup code. Open <http://localhost:8080>, enter the code and create your passkey. `localhost` is the one address where passkeys work without TLS, so this only works in a browser on the same machine.

### Run it for the household

Passkeys need HTTPS and a hostname, and they are bound to that hostname. Decide on the address first: if it changes later, every passkey stops working and access has to be set up again with a recovery code.

```sh
cp .env.example .env    # set PUBLIC_URL, for example https://kiste.example
docker compose --profile caddy up -d
```

The `caddy` profile starts a [Caddy](https://caddyserver.com) reverse proxy that obtains a certificate for the hostname by itself. That needs a public DNS name and ports 80 and 443 reachable from the internet. Leave the profile out if you already run a reverse proxy; point it at port 8080, which is published on `127.0.0.1` only. Notes for home networks without a public name are in [deploy/Caddyfile](deploy/Caddyfile).

Operation in the home network or behind a VPN is recommended. An instance exposed to the internet relies on passkeys, rate limits and the setup code.

### Configuration

| Variable      | Meaning                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| `PUBLIC_URL`  | Address the browser uses. Mandatory. `https://` with a hostname, or `http://localhost`.                    |
| `PORT`        | Port inside the container, default 8080.                                                                   |
| `TZ`          | Time zone of the household.                                                                                |
| `TRUST_PROXY` | `true` if a reverse proxy sits in front, so that rate limits count per client. The Compose file sets this. |
| `LOG_LEVEL`   | `info` by default. The log holds no request lines.                                                         |

Everything the instance stores lives in the volume mounted at `/data`. The container runs without root and with a read-only file system.

### Language model

The characters are played by a language model, one call per scene. Parents choose the provider and the model in the parent area under "Language model": Anthropic, OpenAI, Google, or a local model through [Ollama](https://ollama.com). The list of models comes live from the provider, the small and fast class is suggested, and saving runs one test call. Until a model is chosen the room runs in a demo mode with prepared answers, which is enough to look around and sends nothing anywhere.

The server talks to the provider directly; the browser never sees a key. Keys entered in the parent area are stored encrypted and never shown again. Alternatively they come from the environment:

| Variable                       | Meaning                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`            | Key for Anthropic. A key from the environment wins over a stored one.                                     |
| `OPENAI_API_KEY`               | Key for OpenAI.                                                                                           |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Key for the Gemini API.                                                                                   |
| `OLLAMA_BASE_URL`              | Address of an Ollama server as the container reaches it, for example `http://ollama:11434`.               |
| `INSTANCE_KEY`                 | Secret of at least 32 characters that encrypts stored keys. Without it a key file in the volume is used. |

With a cloud provider, what the child writes leaves your network and is processed under that provider's terms. The parent area shows what each provider's terms say about use by children; reading them is up to you. A local model keeps everything at home.

The address of the Ollama server is something the Plauderkiste server sends requests to. Only a signed-in parent can set it.

### Commands for the operator

```sh
docker compose exec plauderkiste plauderkiste setup-code   # every passkey lost: a new setup code, valid 15 minutes
docker compose exec plauderkiste plauderkiste backup       # consistent copy into /data/backups, while running
docker compose exec plauderkiste plauderkiste status
```

Updates swap the image. Schema changes run at start, forward only, and write a backup to `/data/backups` first.

## How sign-in works

- **Parents** sign in with passkeys only. The first account needs the setup code from the container log; without it the instance would belong to whoever finds it first. Further parents and further devices join through a link with a QR code that works once and for 15 minutes.
- **Children** do not sign in. A parent pairs a device for chosen profiles; from then on the device shows their pictures and the child taps its own. A paired device can only open the child view and can be unpaired in the parent area at any time.
- **The parent area** asks for the passkey on every entry, also on a paired device, and closes again when it is left or after ten idle minutes.

## Development

Node.js 22.18 or newer (the image runs 26). The repository is an npm workspace: `apps/server` (Fastify, SQLite through `node:sqlite`), `apps/web` (React, Vite) and `packages/shared` (types and validation used by both).

```sh
npm ci
printf 'PUBLIC_URL=http://localhost:5173\nDATA_DIR=./data\n' > .env
npm run dev:server    # API on port 8080, prints the setup code
npm run dev:web       # interface on http://localhost:5173
```

| Command             | What it does                                                               |
| ------------------- | -------------------------------------------------------------------------- |
| `npm run lint`      | Biome: formatting and lint rules                                           |
| `npm run typecheck` | TypeScript across all packages                                             |
| `npm test`          | Unit and integration tests of the server                                   |
| `npm run build`     | Builds all packages                                                        |
| `npm run e2e`       | Browser tests against the build, with a virtual passkey (Playwright)       |
| `npm run measure`   | Plays a scripted conversation against a model and reports response times, voice consistency, how the characters deal with the place and, with `-- --part memory`, what they remember over three visits (`-- --help` lists the options) |

Runs against a real model cost money and need a key, so they do not happen in the checks of a pull request. The workflow "Measure with a real model" (`.github/workflows/measure.yml`) is started by hand under Actions. It takes an Anthropic key from the repository secret `MEASURE_ANTHROPIC_API_KEY`, plays a list of runs one after the other and prints each report to the job log between a `=====BEGIN <name>=====` and a `=====END <name> exit <code>=====` line. Its one input is that list: `name|flags` pairs separated by `;`, where the flags are those of `npm run measure`. The log of a public repository is public. The conversations in it are played by a scripted child.

Commits and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org); releases are cut by release-please from them. The repository contains neutral example names only; tests and sample data use the placeholder "Kim".

## Licence

MIT, see [LICENSE](LICENSE).
