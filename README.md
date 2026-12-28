<p align="center">
  <a href="https://t11z.github.io/plauderkiste/"><img src="docs/pictures/banner.webp" width="900" alt="A room with a bear, a robot, a fox, a cat and a mouse on a round rug. Above them hangs a sign: Plauderkiste, a room to write with."></a>
</p>

<h1 align="center">Plauderkiste</h1>

<p align="center">
  <a href="https://t11z.github.io/plauderkiste/"><b>User guide</b></a> ·
  <a href="#running-it">Try it</a> ·
  <a href="docs/OPERATIONS.md">Operations manual</a> ·
  <a href="docs/SPECIFICATION.md">Specification</a>
</p>

<p align="center">
  User guide also in
  <a href="https://t11z.github.io/plauderkiste/de/">Deutsch</a> ·
  <a href="https://t11z.github.io/plauderkiste/fr/">Français</a> ·
  <a href="https://t11z.github.io/plauderkiste/es/">Español</a> ·
  <a href="https://t11z.github.io/plauderkiste/pt/">Português</a> ·
  <a href="https://t11z.github.io/plauderkiste/ru/">Русский</a> ·
  <a href="https://t11z.github.io/plauderkiste/tr/">Türkçe</a> ·
  <a href="https://t11z.github.io/plauderkiste/it/">Italiano</a>
</p>

A room full of computer characters that children between six and ten write with. The characters answer, talk to each other, remember things and offer small tasks. Along the way the child learns to type on a keyboard, and nobody calls it an exercise.

It runs on your own server, for one household, in eight languages. "Plauderkiste" is German for "chatterbox".

## What is in it

### The room

<p align="center"><img src="docs/pictures/room.webp" width="820" alt="The room: Flora the fox and Bolle the bear answer a message in speech bubbles. Below them is the box to write in."></p>

The speech bubbles fill word by word, at the pace the child can read. What went by too fast is in the history. The characters react, babble and laugh, and the sound can be switched off. They remember earlier visits until the parents reset that. A child that asks what they are is told. [A visit in the user guide](https://t11z.github.io/plauderkiste/a-visit/)

### Twenty characters and eight places

<p align="center"><img src="docs/pictures/everybody.webp" width="820" alt="The faces of all twenty characters: Bolle, Pixel, Flora, Cap'n Knurr, Mimi, Luna, Zipp, Okto, Gigi, Hugo, Suri, Bodo, Nimbi, Funki, Theo, Kiki, Sputnik, Lotte, Piko and Quibbel."></p>

The child decides who comes along, three to seven at a time, and where everybody meets. Four places are open from the start, four more cost stars. [Who they are and where they live](https://t11z.github.io/plauderkiste/characters-and-places/)

<p align="center">
  <img src="docs/pictures/places/bakery.webp" width="24%" alt="The bakery with its brick oven">
  <img src="docs/pictures/places/tree-house.webp" width="24%" alt="The tree house in a big tree">
  <img src="docs/pictures/places/cutter.webp" width="24%" alt="The deck of a cutter in a harbour">
  <img src="docs/pictures/places/observatory.webp" width="24%" alt="The observatory with its telescope">
</p>

### Small games and stars

<p align="center">
  <img src="docs/pictures/shop.webp" width="49%" alt="The star shop: kite, hot-air balloon, rainbow and other things for the room, with prices in stars">
  <img src="docs/pictures/album.webp" width="49%" alt="The sticker album, with three stickers in colour and the others pale">
</p>

Now and then a character offers one of 25 games: a riddle, a magic spell to type letter by letter, a story in chapters. The child can take it up, say no or go on talking. The browser sums up how the child types, and keys that are slow to find come up more often in the games. A finished game brings stars for places, decoration, clothes and stickers. [All 25 games](https://t11z.github.io/plauderkiste/small-games-and-stars/)

### The parent area

<p align="center">
  <img src="docs/pictures/typing.webp" width="49%" alt="Charts of half a year: speed, corrections, amount typed and typing time">
  <img src="docs/pictures/cost.webp" width="49%" alt="The cost overview: 45 US cents since the start of the month, by child, task and model">
</p>

Parents see the typing progress and the topics of each visit, without quotes. They get a note when a child wrote about a serious worry, and the child gets a calm card with a checked child helpline, in sixteen countries. There is a daily limit, and an overview of what the language model costs, with a budget. [The report](https://t11z.github.io/plauderkiste/the-report/), [worries](https://t11z.github.io/plauderkiste/worries/), [time and cost](https://t11z.github.io/plauderkiste/time-and-cost/)

### Your own server

One container and one volume. The language model comes from Anthropic, OpenAI or Google, or runs on your own hardware with Ollama. Sign-in is by passkey only. There is no telemetry, and the browser talks to your server and to nobody else. [Memory and privacy](https://t11z.github.io/plauderkiste/memory-and-privacy/)

The interface and the characters speak German, English, French, Spanish, Portuguese, Russian, Turkish and Italian.

## What to know before a child uses it

- With a cloud provider, what the child writes leaves your network and is processed under that provider's terms. Google's terms for the Gemini API exclude services for people under 18. A local model keeps everything at home.
- A language model can miss a worry, see one where there is none, and say things that are wrong. The notes for parents help and do not replace being around.
- Only German counts as proofread. The other seven languages carry a mark where a parent chooses one. The user guide has not been proofread in any language.
- The characters have been tried with one model only, Claude Haiku, in German and English and with a scripted child. The other six languages and nineteen of the 25 small games have not been tried with any model, and no real child has played yet. What is open is listed in the [specification, section 20.3](docs/SPECIFICATION.md#203-open).

## Documentation

- [User guide](https://t11z.github.io/plauderkiste/): for families, from setting up to worries, in eight languages
- [Operating Plauderkiste](docs/OPERATIONS.md): installation, configuration, backup, updates, troubleshooting
- [Specification](docs/SPECIFICATION.md): what the product does and why
- [Appendix A: Quest catalogue](docs/appendix/quests.md)
- [Appendix B: Characters](docs/appendix/characters.md)
- [Appendix C: Orchestration spike](docs/spikes/orchestration.md)
- [Appendix D: Measurement in phase 2](docs/measurements/phase-2.md)
- [Appendix E: Backdrops](docs/appendix/backdrops.md)
- [Appendix F: Measurement in phase 3](docs/measurements/phase-3.md)

## Running it

You need Docker with Compose. To try it on one machine:

```sh
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

The log shows a setup code. Open <http://localhost:8080>, enter the code and create your passkey. `localhost` is the one address where passkeys work without HTTPS, so this only works in a browser on the same machine. Until a language model is chosen in the parent area the room runs in demo mode with prepared answers, which sends nothing anywhere.

For the household you need a hostname and HTTPS. Decide on the hostname first, because passkeys are bound to it. The steps, for the bundled Caddy, a reverse proxy of your own or a home network without a public name, are in [Operating Plauderkiste](docs/OPERATIONS.md#2-installation). The home network or a VPN is the recommended place.

## How sign-in works

- **Parents** sign in with passkeys only. The first account needs the setup code from the container log; without it the instance would belong to whoever finds it first. Further parents and further devices join through a link with a QR code that works once and for 15 minutes.
- **Children** do not sign in. A parent pairs a device for chosen profiles; from then on the device shows their pictures and the child taps its own. A paired device can only open the child view and can be unpaired in the parent area at any time.
- **The parent area** asks for the passkey on every entry, also on a paired device, and closes again when it is left or after ten idle minutes.

## Development

Node.js 22.18 or newer (the image runs 26). The repository is an npm workspace: `apps/server` (Fastify, SQLite through `node:sqlite`), `apps/web` (React, Vite) and `packages/shared` (types and validation used by both). `site` is the user guide. It uses the stage, the drawings and the styles of `apps/web`, and its texts are Markdown in `site/text/<language>/`.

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
| `npm run dev:site`  | The user guide on http://localhost:5174/plauderkiste/                      |
| `npm run build:site` | Builds the user guide into `site/dist/www` and follows every link in it   |
| `npm run pictures`  | Takes the pictures of the user guide, in every language, and of this page again (Playwright) |
| `npm run measure`   | Plays a scripted conversation against a model and reports response times, voice consistency, how the characters deal with the place and, each as a part of its own, what they remember over three visits (`-- --part memory`), how they play quests (`-- --part quests`) and what the second check finds (`-- --part check`); `-- --help` lists the options |

Runs against a real model cost money and need a key, so they do not happen in the checks of a pull request. The workflow "Measure with a real model" (`.github/workflows/measure.yml`) is started by hand under Actions. It takes an Anthropic key from the repository secret `MEASURE_ANTHROPIC_API_KEY`, plays a list of runs one after the other and prints each report to the job log between a `=====BEGIN <name>=====` and a `=====END <name> exit <code>=====` line. Its one input is that list: `name|flags` pairs separated by `;`, where the flags are those of `npm run measure`. The log of a public repository is public. The conversations in it are played by a scripted child.

The user guide is published from `main` by the workflow "User guide" (`.github/workflows/pages.yml`).

Commits and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org); releases are cut by release-please from them. Before a release the price table (`content/prices.json`), the notes on provider terms and the helplines are checked against their sources.

## Licence

The code is free under the [MIT License](LICENSE). The characters with their names, looks and voices, their places, games and stories are not: they come under [terms of their own](LICENSE-CHARACTERS.md). In short, you may run Plauderkiste, alter it, contribute and share what you add to it, but nobody sells the characters or uses them elsewhere without asking.
