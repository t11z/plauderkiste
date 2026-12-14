# Plauderkiste

A room full of computer characters that children between six and ten write with. The characters answer, talk to each other, remember things and offer small tasks. Along the way the child learns to type on a keyboard, without it ever looking like an exercise.

"Plauderkiste" is German for "chatterbox".

## Status

Implementation proceeds in five phases ([specification, section 19](docs/SPECIFICATION.md#19-implementation-phases)). The first one is in place: the skeleton with sign-in. An instance can be set up, parents sign in with passkeys, create child profiles and pair devices, and a child opens the room. The room is still empty: characters, conversations, quests and the rest of the parent area follow in phases 2 to 5.

- [Specification](docs/SPECIFICATION.md)
- [Appendix A: Quest catalogue](docs/appendix/quests.md)
- [Appendix B: Characters](docs/appendix/characters.md)
- [Appendix C: Orchestration spike](docs/spikes/orchestration.md)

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

Commits and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org); releases are cut by release-please from them. The repository contains neutral example names only; tests and sample data use the placeholder "Kim".

## Licence

MIT, see [LICENSE](LICENSE).
