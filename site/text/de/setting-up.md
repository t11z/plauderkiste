---
title: Einrichten
lead: Für alle, die den Server betreiben. Du brauchst einen Rechner mit Docker, eine Adresse mit HTTPS und für echte Gespräche ein Sprachmodell.
pixel: Piep. Drei Teile: Docker, eine Adresse mit HTTPS, ein Sprachmodell.
funki: Noch kein Modell? Das Zimmer läuft auch ohne. Wir können dann nur ein paar Sätze.
---

## Auf einem Rechner ausprobieren {#try-it}
say: Vier Befehle, und das Zimmer läuft auf deinem eigenen Rechner, ohne HTTPS und ohne Modell.
words: installieren installation docker compose localhost test testen schnell start anfangen herunterladen klonen demo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

Im Log steht ein Einrichtungscode. Öffne `http://localhost:8080` in einem Browser auf demselben Rechner, gib den Code ein und erstelle deinen Passkey. Ein zweites Gerät kommt so nicht dazu: Ohne HTTPS erlauben Browser Passkeys nur auf `localhost`.

## Eine Adresse für den Haushalt {#address}
say: Die Familie öffnet eine Adresse mit HTTPS. Passkeys hängen an ihrem Namen, also leg zuerst den Namen fest.
words: domain hostname dns https tls zertifikat caddy nginx proxy vpn internet öffentlich url netzwerk heimnetz

Passkeys gehören zu dem Hostnamen, für den sie erstellt wurden. Ändert er sich, braucht jedes Elternteil einen neuen Passkey, und jedes Gerät muss neu gekoppelt werden. Trag die Adresse als `PUBLIC_URL` in die Datei `.env` ein und entscheide, wer für HTTPS sorgt:

| HTTPS von | Was es braucht |
| --- | --- |
| Caddy, wird mitgeliefert | Einen öffentlichen Namen, der auf den Rechner zeigt, und offene Ports 80 und 443. Starte mit `docker compose --profile caddy up -d`. |
| Deinem eigenen Reverse Proxy | Er zeigt auf `127.0.0.1:8080`. Er darf die Antwort des Zimmers nicht sammeln, sonst kommen die Sprechblasen schubweise. |
| Einem Heimnetz ohne öffentlichen Namen | Ein Zertifikat über eine DNS-Challenge oder die eigene Zertifizierungsstelle von Caddy, deren Stammzertifikat auf jedes Gerät muss. |

Empfohlen ist das Heimnetz oder ein VPN. Die Schritte für jeden Weg stehen im [Betriebshandbuch](docs/OPERATIONS.md#2-installation).

## Erste Schritte im Elternbereich {#first-steps}
say: Sprachmodell, Hilfetelefon, Kind, Gerät. Nach dem vierten Schritt kann dein Kind loslegen.
words: anfangen profil konfigurieren einstellungen anlegen erstellen spitzname bild anrede geschlecht

1. {model.title}: Anbieter wählen, Schlüssel eintragen, Modell aussuchen. Beim Speichern läuft ein Testaufruf und meldet, wie lange er gedauert hat.
2. {helpline.title}: Land wählen. Ohne Land steht auf der Karte für ernste Sorgen keine Nummer.
3. {children.add}: Spitzname, Bild, Sprache und Lesestufe. Die Figuren benutzen den Spitznamen, ein Vorname genügt also. Zwölf Profile sind möglich.
4. {devices.pairThis}: auf dem Gerät, das dein Kind benutzt. Für ein anderes wähle {devices.pairOther} und scanne dort den Code.

![Das Formular für ein Kinderprofil: Spitzname, wie die Figuren über das Kind sprechen, Bild, Sprache im Zimmer und Lesestufe.](child-form)

Die Lesestufe bestimmt, wie lang eine Sprechblase wird und wie schnell sie sich füllt. Was jede Stufe bedeutet, steht unter [Mitlesen](a-visit#reading-along).

## Die acht Sprachen {#languages}
say: Der Elternbereich richtet sich nach deinem Browser. Wir schreiben in der Sprache, die du fürs Kind einstellst.
words: deutsch englisch französisch spanisch portugiesisch russisch türkisch italienisch übersetzung sprechen zweisprachig sprache

Deutsch, Englisch, Französisch, Spanisch, Portugiesisch, Russisch, Türkisch und Italienisch. Der Elternbereich nimmt die Sprache des Browsers, und unten auf der Seite kannst du sie ändern. Im Zimmer gilt die Sprache aus dem Profil des Kindes, zwei Kinder können also zwei Sprachen haben.

Zungenbrecher, Zaubersprüche und Reime sind für jede Sprache geschrieben und nicht übersetzt. Nur die deutschen Texte sind von einem Muttersprachler gegengelesen. Die anderen Sprachen sind in der Liste gekennzeichnet.

## Ein Sprachmodell auswählen {#language-model}
say: Ein kleines, schnelles. Welche das sind, zeigt die Liste. Mit Ollama läuft es sogar bei dir zu Hause.
words: ki llm anbieter anthropic claude openai chatgpt gpt google gemini ollama lokal offline schlüssel api bedingungen alter unter 13 18 modelle

Die Liste der Modelle kommt vom Anbieter, und die kleinen, schnellen sind als empfohlen markiert. Für die ist das Zimmer gebaut, und sie kosten am wenigsten.

| Anbieter | Was seine Bedingungen über Kinder sagen |
| --- | --- |
| Anthropic | Dienste für Minderjährige sind mit Schutzmaßnahmen erlaubt. Nutzer müssen erfahren, dass sie mit einer KI reden. |
| OpenAI | Dienste für Minderjährige sind mit Schutzmaßnahmen erlaubt. Für Kinder unter 13 ist Zero Data Retention Pflicht, und die musst du mit OpenAI vereinbaren. |
| Google | Die Bedingungen der Gemini-API schließen Dienste für Menschen unter 18 aus. |
| Ollama | Läuft auf eigener Hardware. Nichts verlässt das Haus. |

*Stand Dezember 2026, keine Rechtsberatung.*

Bisher sind die Figuren nur mit Claude Haiku erprobt. Ein lokales Modell muss eine Szene in 30 Sekunden fertig haben und sich an das Format halten. Schafft es das nicht, merkst du es daran, dass die Figuren nur vorbereitete Sätze sagen.

Bis du ein Modell gewählt hast, läuft das Zimmer im Vorführmodus: Die Figuren antworten mit vorbereiteten Sätzen, und nichts verlässt deinen Server.

## Wie Eltern sich anmelden {#sign-in}
say: Mit einem Passkey, jedes Mal, wenn du den Elternbereich betrittst. Ein Passwort gibt es nicht.
words: login anmelden anmeldung einloggen konto passwort fingerabdruck gesicht verloren vergessen zweites elternteil partner mutter vater

Das erste Konto braucht den Einrichtungscode aus dem Log, damit die Instanz nicht dem gehört, der sie zuerst findet. Der Elternbereich fragt bei jedem Betreten nach dem Passkey und schließt sich, wenn du ihn verlässt oder zehn Minuten nichts tust.

{parents.invite} erzeugt einen Link für das zweite Elternteil. Er gilt einmal und 15 Minuten lang. Ein zweites eigenes Gerät fügst du genauso hinzu, und jedes von beiden bringt dich wieder hinein, wenn ein Passkey verloren geht.

Sind alle Passkeys verloren, gibt der Betreiber des Servers mit `docker compose exec plauderkiste plauderkiste setup-code` einen neuen Einrichtungscode aus. Kinder und Einstellungen bleiben, wie sie sind.

## Wie ein Kind hineinkommt {#devices}
say: Kinder melden sich nicht an. Du koppelst das Gerät einmal, und dein Kind klickt auf sein Bild.
words: login tablet laptop handy computer koppeln kopplung code gestohlen verloren entkoppeln profil geschwister tastatur app browser ipad android

![Die Startseite auf einem gekoppelten Gerät: die Frage, wer heute plaudert, über den Bildern von zwei Kindern, Kim und Robin.](profiles)

Ein gekoppeltes Gerät öffnet die Kinderansicht und sonst nichts. Welche Profile es zeigt, bestimmst du. Ein verlorenes Gerät entkoppelst du unter {devices.title}, dann ist es sofort ausgesperrt.

Nimm einen Computer mit echter Tastatur. Das Zimmer funktioniert auch auf dem Tablet, aber was ein Kind auf Glas tippt, wird nicht gemessen.

## Backups, Updates und Störungen {#running}
say: Im Betriebshandbuch stehen die Befehle für Backups und Updates und eine Tabelle für Störungen.
words: update aktualisieren aktualisierung backup sicherung wiederherstellen version fehler problem kaputt fehlersuche log absturz hängt

Zwei Befehle solltest du hier kennen. Der erste macht ein Backup bei laufendem Server, der zweite holt eine neue Version:

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

Ein Backup behält, was die Instanz später löscht, auch Gespräche. Wie du eines zurückspielst, wie du zu einer älteren Version zurückkehrst und was bei Störungen hilft, steht im [Betriebshandbuch](docs/OPERATIONS.md).
