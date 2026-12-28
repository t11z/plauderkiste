---
title: Setting up
lead: For whoever runs the server. You need a machine with Docker and an address with HTTPS, and for real conversations a language model.
pixel: Beep. Three parts: Docker, an address with HTTPS, a language model.
funki: No model yet? The room runs without one. We only know a few sentences then.
---

## Try it on one machine {#try-it}
say: Four commands, and the room runs on your own computer, without HTTPS and without a model.
words: install installation docker compose localhost test quick start begin download clone demo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

The log shows a setup code. Open `http://localhost:8080` in a browser on the same machine, enter the code and create your passkey. A second device cannot join this way: browsers allow passkeys without HTTPS on `localhost` only.

## An address for the household {#address}
say: The family opens one address with HTTPS. Passkeys are bound to its name, so choose the name first.
words: domain hostname dns https tls certificate caddy nginx proxy vpn internet public url network

Passkeys belong to the hostname they were made for. If it changes, every parent needs a new passkey and every device has to be paired again. Write the address into `PUBLIC_URL` in the file `.env` and choose who provides HTTPS:

| HTTPS from | What it takes |
| --- | --- |
| Caddy, which comes along | A public name that points to the machine, and ports 80 and 443 open. Start with `docker compose --profile caddy up -d`. |
| Your own reverse proxy | Point it at `127.0.0.1:8080`. It must not collect the response of the room, or the bubbles arrive in bursts. |
| A home network without a public name | A certificate through a DNS challenge, or Caddy’s own certificate authority, whose root certificate goes onto every device. |

The home network or a VPN is the recommended place. The steps for each way are in the [operations manual](docs/OPERATIONS.md#2-installation).

## First steps in the parent area {#first-steps}
say: Language model, helpline, child, device. After the fourth step your child can start.
words: begin profile configure settings create nickname picture address gender

1. {model.title}: pick a provider, enter the key, choose a model. Saving makes one test call and says how long it took.
2. {helpline.title}: pick your country. Without it the card for serious worries has no number on it.
3. {children.add}: nickname, picture, language and reading level. The characters use the nickname, so a first name is enough. There can be twelve profiles.
4. {devices.pairThis}: on the device your child will use. For a different one, choose {devices.pairOther} and scan the code there.

![The form for a child profile: nickname, how the characters refer to the child, picture, language in the room and reading level.](child-form)

The reading level sets how long a speech bubble gets and how fast it fills. What each level means is under [reading along](a-visit#reading-along).

## The eight languages {#languages}
say: The parent area follows your browser. We write in the language you set for your child.
words: german deutsch english french spanish portuguese russian turkish italian translation speak bilingual

German, English, French, Spanish, Portuguese, Russian, Turkish and Italian. The parent area takes the language of the browser, and you can change it at the bottom of the page. The room speaks the language in the profile of the child, so two children can have two languages.

Tongue twisters, magic spells and rhymes are written for each language and not translated. Only the German texts have been proofread by a native speaker. The other languages are marked in the list.

## Choosing a language model {#language-model}
say: A small, fast one. The list marks which. With Ollama it can run in your own house.
words: ai llm provider anthropic claude openai chatgpt gpt google gemini ollama local offline key api terms age under 13 18

The list of models comes from the provider, and the small, fast ones are marked as recommended. The room was built for those, and they cost the least.

| Provider | What its terms say about children |
| --- | --- |
| Anthropic | Services for minors are permitted with safeguards. Users have to be told that they talk to an AI. |
| OpenAI | Services for minors are permitted with safeguards. For children under 13, zero data retention is required, and you have to arrange it with OpenAI. |
| Google | The terms of the Gemini API exclude services for people under 18. |
| Ollama | Runs on your own hardware. Nothing leaves the house. |

*As of December 2026, not legal advice.*

So far the characters have been tried with Claude Haiku only. A local model has to finish a scene within 30 seconds and keep to the format. One that cannot shows as characters that only say prepared lines.

Until you choose a model, the room runs in demo mode: the characters answer with prepared sentences, and nothing leaves your server.

## How parents sign in {#sign-in}
say: With a passkey, each time you enter the parent area. There is no password.
words: login log in account password fingerprint face lost forgot second partner mother father

The first account needs the setup code from the log, so that the instance does not belong to whoever finds it first. The parent area asks for the passkey on every entry and closes when you leave it or after ten idle minutes.

{parents.invite} makes a link for the second parent. It works once and for 15 minutes. A second device of your own is added the same way, and either one gets you back in if a passkey is lost.

If every passkey is lost, whoever runs the server prints a new setup code with `docker compose exec plauderkiste plauderkiste setup-code`. Children and settings stay as they are.

## How a child gets in {#devices}
say: Children do not sign in. You pair the device once, and your child taps its picture.
words: login tablet laptop phone computer pairing code stolen unpair profile sibling keyboard app browser ipad android

![The start page on a paired device: the question “Who is chatting today?” above the pictures of two children, Kim and Robin.](profiles)

A paired device opens the child view and nothing else. You choose which profiles it shows. A device that got lost is unpaired under {devices.title} and is locked out at once.

Use a computer with a real keyboard. The room also works on a tablet, but what a child types on glass is not measured.

## Backups, updates and trouble {#running}
say: The operations manual has the commands for backups and updates, and a table for trouble.
words: update upgrade backup restore version error problem broken troubleshooting log crash stuck

Two commands are worth knowing here. The first makes a backup while the server runs, the second fetches a new version:

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

A backup keeps what the instance deletes later, conversations included. How to restore one, how to go back a version and what to do when something does not work is in the [operations manual](docs/OPERATIONS.md).
