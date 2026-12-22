# Plauderkiste

A room full of computer characters that children between six and ten write with. The characters answer, talk to each other, remember things and offer small tasks. Along the way the child learns to type on a keyboard, without it ever looking like an exercise.

"Plauderkiste" is German for "chatterbox".

## What is in it

- **The room.** Three to seven of twenty characters, seated by the child, in one of eight places. Comic speech bubbles that fill word by word, reactions, a history that can be read back, and sound that can be switched off.
- **Small games.** Now and then a character offers one of 25: a riddle, a magic spell to type letter by letter, a story in chapters. The child can take it up, say no or go on talking. A finished game brings stars, and stars open places, decoration, things for the characters to wear and stickers for an album.
- **Memory.** The characters remember earlier visits. Parents can reset it.
- **Typing practice** that is never called that. The browser sums up how the child types, and the keys a child avoids or often corrects come up more often in the small games.
- **The parent area.** Typing progress, the topics of each visit and never quotes, notes when a child wrote about a serious worry, a daily limit, and what the language model costs, with a budget.
- **Protection.** A calm card with a checked child helpline when a message sounds like a serious worry (sixteen countries), and characters that say what they are when a child asks.
- **Eight languages:** German, English, French, Spanish, Portuguese, Russian, Turkish and Italian.
- **Your own server.** One container, with Anthropic, OpenAI, Google or a local model through Ollama. Passkeys only. No telemetry, and no request from the browser to anywhere else.

## What to know before a child uses it

- With a cloud provider, what the child writes leaves your network and is processed under that provider's terms. Google's terms for the Gemini API exclude services for people under 18. A local model keeps everything at home.
- A language model can miss a worry, see one where there is none, and say things that are wrong. The notes for parents help and do not replace being around.
- Only German counts as proofread. The other seven languages carry a mark where a parent chooses one.
- The characters have been tried with one model only, Claude Haiku, in German and English and with a scripted child. The other six languages and nineteen of the 25 small games have not been tried with any model, and no real child has played yet. What is open is listed in the [specification, section 20.3](docs/SPECIFICATION.md#203-open).

## Documentation

- [Operating Plauderkiste](docs/OPERATIONS.md): installation, configuration, backup, updates, troubleshooting
- [Specification](docs/SPECIFICATION.md)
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
| `npm run measure`   | Plays a scripted conversation against a model and reports response times, voice consistency, how the characters deal with the place and, each as a part of its own, what they remember over three visits (`-- --part memory`), how they play quests (`-- --part quests`) and what the second check finds (`-- --part check`); `-- --help` lists the options |

Runs against a real model cost money and need a key, so they do not happen in the checks of a pull request. The workflow "Measure with a real model" (`.github/workflows/measure.yml`) is started by hand under Actions. It takes an Anthropic key from the repository secret `MEASURE_ANTHROPIC_API_KEY`, plays a list of runs one after the other and prints each report to the job log between a `=====BEGIN <name>=====` and a `=====END <name> exit <code>=====` line. Its one input is that list: `name|flags` pairs separated by `;`, where the flags are those of `npm run measure`. The log of a public repository is public. The conversations in it are played by a scripted child.

Commits and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org); releases are cut by release-please from them. Before a release the price table (`content/prices.json`), the notes on provider terms and the helplines are checked against their sources.

## Licence

MIT, see [LICENSE](LICENSE).
