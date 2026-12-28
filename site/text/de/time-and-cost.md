---
title: Zeit und Kosten
lead: Zwei Grenzen, die du setzen kannst: Minuten pro Tag für jedes Kind und Dollar pro Monat für das Sprachmodell.
bolle: Wenn die Zeit um ist, sagt einer von uns gute Nacht, und wir gehen alle schlafen.
hugo: Jeder Aufruf steht auf meiner Liste. Mit Preis. In Dollar.
---

## Das Tageslimit {#daily-limit}
say: Dreißig Minuten am Tag, wenn du nichts anderes einstellst: 10 bis 120 oder kein Limit.
words: bildschirmzeit zeit minuten stunde lange spielen verlängern mehr heute schlafenszeit ende stopp begrenzen grenze

Jedes Kind beginnt mit 30 Minuten am Tag. Im Elternbereich unter {children.title}, {children.time} wählst du zwischen 10 und 120 Minuten oder {time.none}. Eine Änderung gilt sofort. Ein Knopf dort gibt 15 Minuten für heute dazu, auch mehrmals.

Drei Minuten vor Schluss werden die Figuren allmählich müde, und es beginnt kein neues Spiel mehr. Dann sagt eine gute Nacht, und das Zimmer schläft bis morgen. Einen Countdown auf dem Bildschirm gibt es nicht.

![Das schlafende Zimmer: Alle Figuren haben die Augen zu, und eine Zeile sagt, dass alle schlafen.](night)

Eine Nachricht, die dein Kind in den zwei Minuten nach dem Ende noch schickt, wird beantwortet, falls es eine wichtige war.

## Warum alle schlafen {#asleep}
say: Die Zeit des Tages ist aufgebraucht oder das Budget. Welches von beiden, verrät der Satz im Zimmer.
words: schlafen schläft schlafend nacht geht nicht funktioniert antwortet gesperrt aufwecken wecken warum geschlossen müde

| Was im Zimmer steht | Grund | Was weckt |
| --- | --- | --- |
| {room.night} | Das Tageslimit ist erreicht. | Der nächste Tag oder mehr Minuten von dir. |
| {room.pause} | Das Budget ist erreicht. | Der nächste Zeitraum oder ein höheres Budget. |
| {room.asleep} | Zehn Minuten ohne Nachricht. | Dein Kind, mit einem Klick. |
| {room.resting} | Das Sprachmodell hat dreimal nacheinander nicht geantwortet. | Die nächste Nachricht. Was los ist, steht im Elternbereich. |

## Was ein Besuch kostet {#price}
say: Rund zwei US-Cent mit einem kleinen Modell. Mit einem mittleren sind es 30 bis 40.
words: preis geld teuer günstig billig dollar euro rechnung zahlen cent kostenlos gratis umsonst token kostet kosten

| Modell | Ein Besuch mit 40 Nachrichten |
| --- | --- |
| Kleine Klasse, zum Beispiel Claude Haiku | rund 2 US-Cent |
| Mittlere Klasse, zum Beispiel Claude Sonnet | 30 bis 40 US-Cent |
| Ollama auf eigener Hardware | dein Strom |

*Zu Preisen vom Dezember 2026.*

Plauderkiste selbst kostet nichts. Du bezahlst den Anbieter des Modells über ein eigenes Konto.

## Die Kostenübersicht {#overview}
say: Was seit Monatsanfang ausgegeben wurde, für welches Kind, wofür, und worauf es hinausläuft.
words: verbrauch statistik monat zeitraum aufstellung prognose je kind schätzung ausgaben

![Die Kostenübersicht: der Betrag seit Beginn des Zeitraums, eine Prognose, das Budget und eine Tabelle nach Kind, Aufgabe und Modell.](cost)

{cost.title} im Elternbereich teilt den Betrag nach Kind, Aufgabe und Modell auf. Ein Zeitraum beginnt am Monatsersten oder an dem Tag, den du wählst. Die Beträge sind eine Schätzung anhand einer Preisliste, die mit der Version kommt. Für ein Modell ohne Preis kannst du einen eintragen. Verbindlich ist die Rechnung des Anbieters.

## Ein Budget setzen {#budget}
say: Du nennst einen Betrag. Bei 80 Prozent warne ich, und wenn du willst, ruht das Zimmer bei 100.
words: grenze maximum deckel obergrenze stopp ausgaben warnung kontrolle limit

{cost.setBudget} nimmt einen Betrag je Zeitraum entgegen. Ab 80 Prozent davon zeigt die Übersicht eine Warnung. Mit gesetztem Häkchen ruhen die Figuren, sobald der Betrag erreicht ist, für alle Kinder und bis zum nächsten Zeitraum.

Der Stopp kann um ein paar Cent danebenliegen, weil erst nach jedem Aufruf geprüft wird. Setz auch beim Anbieter ein Ausgabenlimit. Das hält, selbst wenn hier etwas schiefgeht.
