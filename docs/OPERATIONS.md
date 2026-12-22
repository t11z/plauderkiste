# Operating Plauderkiste

For whoever runs the container. What the application does and why is in the [specification](SPECIFICATION.md).

All commands are run in the directory that holds `compose.yaml`.

## 1. What you need

- Docker with Compose, on amd64 or arm64.
- An address with HTTPS. Passkeys work on no other page, with one exception: `http://localhost` on the machine itself.
- A language model: a key for Anthropic, OpenAI or Google, or an [Ollama](https://ollama.com) server. Without one the room runs in demo mode with prepared answers.

One instance serves one household. Several instances on the same volume are not supported.

## 2. Installation

```sh
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
cp .env.example .env
```

Set `PUBLIC_URL` in `.env` to the address the family will open, for example `https://kiste.example`. Decide on it once: passkeys are bound to the hostname (section 8).

Then choose who provides HTTPS.

**Caddy from the Compose file.** It obtains and renews the certificate by itself. That needs a public DNS name that points to this machine and ports 80 and 443 reachable from the internet.

```sh
docker compose --profile caddy up -d
```

**A reverse proxy you already run.** Start without the profile and point the proxy at `127.0.0.1:8080`.

```sh
docker compose up -d
```

The proxy must

- serve the application at the root of a hostname, not below a path;
- set `X-Forwarded-For`, because the limits on sign-in and messages count per client address;
- pass on responses as they arrive. The room is one long response (server-sent events) with a sign of life every 25 seconds, so a read timeout has to be longer than that. The header `X-Accel-Buffering: no` tells nginx not to collect it.

**A home network without a public name.** Two ways: a certificate for a real domain obtained through a DNS challenge, or Caddy's own certificate authority (`tls internal` in `deploy/Caddyfile`), whose root certificate then has to be installed on every device. Browsers refuse passkeys on a page whose certificate they do not trust.

The home network or a VPN is the recommended place. An instance that is open to the internet relies on passkeys, rate limits and the setup code.

### First start

```sh
docker compose logs plauderkiste
```

The log shows a setup code. Open the address, enter the code and create the first passkey. The code changes with every start until the first account exists.

Then, in the parent area:

1. **Language model**: provider, key, model. Saving runs one test call.
2. **Child helpline**: the country. Without it the card for serious worries names no number.
3. **Children**: a profile per child.
4. **Devices**: pair the device the child uses. Children do not sign in.

## 3. Configuration

Set in `.env`. A change takes effect with `docker compose up -d`.

| Variable | Meaning |
|---|---|
| `PUBLIC_URL` | Address the browser uses. Mandatory. `https://` with a hostname and no path, or `http://localhost`. |
| `TZ` | Time zone of the household, `Europe/Berlin` by default. The daily limit, the billing period and the time of day in the room follow it. |
| `PORT` | Port on this machine, 8080 by default. It is published on `127.0.0.1` only. |
| `PLAUDERKISTE_VERSION` | Version of the image, `latest` by default (section 6). |
| `TRUST_PROXY` | `true` in the Compose file. Set it to `false` if clients reach the container without a proxy: they could otherwise forge their address. |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` | Provider keys. A key set here wins over one entered in the parent area and cannot be changed there. |
| `OLLAMA_BASE_URL` | Address of an Ollama server as the container reaches it. |
| `INSTANCE_KEY` | Secret of at least 32 characters that encrypts what parents enter as secrets: provider keys and the address of the webhook. Without it a key file in the volume is used. |

`LOG_LEVEL` (default `info`) is not passed on by the Compose file; add it under `environment` if you need it.

Everything else is set in the parent area.

## 4. Language model

**Cloud provider.** What a child writes leaves your network and is processed under the provider's terms. The parent area links to what each provider says about use by children. Set a spending limit with the provider as well: the cost overview is an estimate, and its budget stops at the estimate.

**Ollama.** From inside the container, `localhost` is the container itself. An Ollama server in the same Compose project is `http://ollama:11434`. One that runs on the Docker host needs a name for the host, on Linux through an extra entry in `compose.yaml`:

```yaml
services:
  plauderkiste:
    extra_hosts:
      - "host.docker.internal:host-gateway"
```

The address is then `http://host.docker.internal:11434`, and Ollama has to listen on more than `127.0.0.1` (`OLLAMA_HOST=0.0.0.0`, behind a firewall). A scene has to be ready within 30 seconds. A model that is too slow for that, or that does not keep to the required format, shows as characters that only say prepared lines.

**Connections the server opens.** A firewall for outgoing traffic needs to allow the provider in use and nothing else:

| Purpose | Host |
|---|---|
| Anthropic | `api.anthropic.com` |
| OpenAI | `api.openai.com` |
| Google | `generativelanguage.googleapis.com` |
| Ollama, webhook | the addresses you entered |

The browser loads everything from the instance itself.

## 5. Backup and restore

```sh
docker compose exec plauderkiste plauderkiste backup
```

This writes a consistent copy to `/data/backups/manual-<time>.sqlite` while the server runs. Copying the database file by hand while the server runs is not safe.

A backup that stays in the volume does not survive the loss of the machine. Copy it out:

```sh
docker compose cp plauderkiste:/data/backups/manual-20261222T183614Z.sqlite .
docker compose cp plauderkiste:/data/instance.key .
```

`instance.key` exists only if parents entered a provider key or a webhook and `INSTANCE_KEY` is not set. Without the key a restored instance works, and those entries have to be made again. Keep key and database in different places if you can: together they reveal the provider keys.

For a daily copy, let cron of the host run the command (`-T` because there is no terminal) and delete old ones:

```sh
docker compose exec -T plauderkiste plauderkiste backup
docker compose exec -T plauderkiste find /data/backups -name 'manual-*.sqlite' -mtime +14 -delete
```

**A backup keeps what the instance has deleted since:** conversations, notes about worries, whole profiles. The retention periods do not reach into backups. Keep a backup no longer than you want those things to exist, the ones made before a migration included.

### Restore

```sh
docker compose cp manual-20261222T183614Z.sqlite plauderkiste:/data/backups/    # if it is not in the volume
docker compose stop plauderkiste
docker compose run --rm --entrypoint sh plauderkiste -c '
  cd /data && mkdir replaced && mv plauderkiste.sqlite* replaced/ &&
  cp backups/manual-20261222T183614Z.sqlite plauderkiste.sqlite'
docker compose start plauderkiste
```

The database that was in use is kept in `/data/replaced`; delete the directory once everything is in order. Passkeys and devices that were added after the backup are gone and have to be added again.

## 6. Updates

```sh
docker compose pull && docker compose up -d
```

What changed is in the [releases](https://github.com/t11z/plauderkiste/releases). If a release changes the database, the server writes `/data/backups/before-schema-<n>-<time>.sqlite` first and then migrates.

There is no check for updates in the application. To decide on every version yourself, set `PLAUDERKISTE_VERSION` in `.env`: `0.1` follows the corrections of that series, `0.1.0` stays where it is.

**Going back.** Migrations go forward only. An older image refuses to start on a database that is newer than itself and says so in the log. Set the older version, restore the backup `before-schema-…` (section 5) and start. What happened after the update is lost.

## 7. Commands

```sh
docker compose exec plauderkiste plauderkiste <command>
```

| Command | What it does |
|---|---|
| `setup-code` | Prints a code that creates a new parent account. Valid for 15 minutes. |
| `backup [file]` | Writes a consistent copy of the database, to `/data/backups` unless a file is named. |
| `status` | Shows the schema version and how many accounts, profiles and devices exist. |
| `health` | Ends with 0 if the server answers. The container's health check uses it. |

## 8. Lost access and a new address

**Every passkey lost.** Run `setup-code`, open the address it prints and enter the code. This creates a new parent account beside the old one. Children, memory and settings are untouched. Remove the old account under "Parents and passkeys".

**One passkey lost.** Sign in with another one and remove it there. A second passkey, or a second parent, makes the command above unnecessary.

**A new hostname.** Passkeys and paired devices belong to the old one. Change `PUBLIC_URL`, run `docker compose up -d`, then proceed as with lost passkeys and pair the devices again.

**A device that went missing.** Unpair it in the parent area under "Devices". It loses access at once.

Whoever can run commands in the container, or read the volume, can read and change everything. Passkeys protect against the network, not against the host.

## 9. Data

Everything lives in the volume `data`, mounted at `/data`:

| Path | Content |
|---|---|
| `plauderkiste.sqlite` (with `-wal` and `-shm` while running) | the database |
| `instance.key` | key for stored secrets, unless `INSTANCE_KEY` is set |
| `backups/` | manual backups and those made before a migration; the application never deletes them |

The database is not encrypted, except for provider keys and the address of the webhook. If the disk may fall into other hands, encrypt the disk.

What is stored in detail, and for how long, is in the specification, [section 16](SPECIFICATION.md#16-data-and-privacy). The wording of conversations is kept for 30 days unless parents choose another number from 0 to 90. A job deletes what has expired every quarter of an hour.

The log contains no conversation text, no names of children and no request lines. Its first lines contain the setup code as long as no account exists.

## 10. Notifications

Under "Notes about worries", "Notification", parents can enter an address that is called when a serious note about a child is stored. The call is a `POST` with one sentence of plain text that says a note is waiting. It names no child, no topic and no quote. A notification service such as [ntfy](https://ntfy.sh) accepts it as it is; run your own, because whoever runs the service learns that there was a note, and when.

A call has 5 seconds, is tried again after 10 seconds and after another minute, and is made at most once in five minutes.

Outages can be watched from outside: `GET /healthz` answers with status 200 as long as the server runs. It says nothing about the language model.

## 11. When something does not work

| What you see | Cause and remedy |
|---|---|
| The container restarts again and again | The last line of `docker compose logs plauderkiste` names the reason: `PUBLIC_URL` missing or without `https`, `INSTANCE_KEY` too short, or a database that is newer than the image (section 6). |
| The browser offers no passkey, or creating one fails | The page is not open at exactly the address in `PUBLIC_URL`, or the browser does not trust its certificate. |
| Signing in says there were too many attempts, for everybody at once | The proxy does not send `X-Forwarded-For`, or `TRUST_PROXY` is off, so all clients count as one. |
| Bubbles appear in bursts or only after a reload | The proxy collects the response. Switch its buffering off for this host. |
| The room loses its connection every minute or so | The proxy closes long responses. Raise its read timeout. |
| Characters only say prepared lines | No model is chosen (demo mode), or calls fail. "Language model" in the parent area says why: key rejected, provider not reached, answers without the required format, or errors of the provider, such as a quota that is used up. |
| "No key yet", although a key was entered | `INSTANCE_KEY` or `instance.key` is not the one they were stored with. Enter the key again. |
| The characters are asleep during the day | The child's daily limit or the budget is used up. The parent area shows which, under "Children" and "Cost". |
