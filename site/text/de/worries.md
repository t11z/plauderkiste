---
title: Sorgen
lead: Was passiert, wenn dein Kind von etwas schreibt, das es bedrückt, was du davon erfährst und was das Zimmer nicht kann.
mimi: Wir versprechen keinem Kind, ein Geheimnis vor dir zu bewahren.
theo: Erst trösten wir. Dann sagen wir, einmal, wer helfen könnte.
---

## Was im Zimmer passiert {#in-the-room}
say: Erst trösten wir. Dann sagt einer von uns, einmal, dass es gut ist, mit einem Erwachsenen zu reden.
words: traurig angst mobbing gewalt selbstverletzung fremder gefahr notfall hilfe karte hilfekarte ernst trost suizid selbstmord geschlagen depression gemobbt mobben

Die Figuren halten zum Kind, trösten es und ermutigen es dann einmal, mit jemandem zu reden, dem es vertraut. Sie wiederholen den Rat nicht, es sei denn, das Kind kommt darauf zurück.

Bei einer ernsten Sorge erscheint über den Köpfen eine Karte und bleibt bis zum Ende des Besuchs. Sie nennt das Hilfetelefon für Kinder in deinem Land. Gewalt, Selbstverletzung und Kontakt durch Fremde gelten immer als ernst.

![Das Zimmer mit der Hilfekarte: Das Kind ist damit nicht allein und soll mit einem Erwachsenen reden, dem es vertraut. Dazu die Nummer eines Hilfetelefons.](help-card)

## Was du erfährst {#notes}
say: Den Tag und das Thema. Bei einer ernsten Sorge auch einen Satz und einen Tipp für das Gespräch.
words: benachrichtigung hinweis meldung nachricht eltern informiert bericht thema umschreibung tipp zuhause familie missbrauch

| Sorge | Was der Hinweis im Bericht sagt |
| --- | --- |
| {notes.level.mild} | Datum und Thema. |
| {notes.level.serious} | Datum, Thema, ein Satz in anderen Worten als denen des Kindes und ein Tipp für das Gespräch. |
| {notes.level.serious}, betrifft das Zuhause | Datum und Thema. Kein Satz und keine Themen zu diesem Besuch. |

![Hinweise auf Sorgen im Bericht, jeder mit Datum und Thema, einer mit einem Satz und einem Tipp.](notes)

Ein Hinweis zum Zuhause kommt ohne Satz aus, denn wenn ein Kind Angst vor jemandem in der Familie hat, liest vielleicht genau dieser Mensch mit. Die Figuren nennen dann Vertrauenspersonen außerhalb der Familie.

Hinweise bleiben 90 Tage. Die Tipps sind allgemein gehalten, und niemand mit kinderpsychologischem Hintergrund hat sie geprüft.

## Drei Schalter für mehr {#switches}
say: Wortlaut anzeigen, jede Nachricht zweimal lesen oder eine Adresse aufrufen. Alle drei sind anfangs aus.
words: webhook ntfy push mail e-mail sms benachrichtigen handy zweite prüfung wortlaut zitat wörtlich einstellungen

Sie stehen im Elternbereich unter {worries.title}.

| Schalter | Was er tut |
| --- | --- |
| {worries.verbatimTitle} | Ein ernster Hinweis zeigt auch, was das Kind geschrieben hat, solange die Nachricht noch gespeichert ist. Für Hinweise zum Zuhause gilt das nie, und das Einschalten wird mit deinem Namen protokolliert. |
| {worries.checkTitle} | Das Modell liest jede Nachricht ein zweites Mal, nur auf Sorgen hin. Das ist ein Aufruf mehr je Nachricht. In der bisher einzigen Messung fand es nichts, was beim ersten Lesen übersehen worden war. |
| {worries.hookTitle} | Ein ernster Hinweis ruft eine Adresse auf, zum Beispiel deinen eigenen [Benachrichtigungsdienst](docs/OPERATIONS.md#10-notifications). Sie bekommt einen festen Satz ohne Namen und Thema. Ohne sie erfährst du von einem Hinweis, wenn du den Elternbereich öffnest. |

## Die Hilfetelefone {#helplines}
say: Für sechzehn Länder haben wir eine geprüfte Nummer. Wähl deines im Elternbereich.
words: telefon nummer anrufen land hotline seelsorge sorgentelefon

{helplines}

Jeder Eintrag wurde im Dezember 2026 mit der Website der Organisation oder Behörde verglichen. In Brasilien und der Türkei ist es eine allgemeine staatliche Nummer, die auch Anrufe von Kindern annimmt. Fehlt dein Land oder hast du keines gewählt, verweist die Karte nur auf Erwachsene, denen das Kind vertraut.

## Was das Zimmer nicht kann {#limits}
say: Wir können eine Sorge übersehen und eine sehen, wo keine ist. Dich ersetzen wir nicht.
words: übersehen fehler falsch fehlalarm verlässlich zuverlässig vertrauen therapie ersatz verantwortung sicher sicherheit

Ob eine Nachricht nach einer Sorge klingt, entscheidet ein Sprachmodell. Es wird manche übersehen und andere melden, die keine sind. Kein Hinweis heißt, dass nichts bemerkt wurde, und mehr heißt es nicht.

Was die Stufen bedeuten und wonach das Modell urteilen soll, steht in der [Spezifikation](docs/SPECIFICATION.md#10-protecting-the-child). Was Eltern sonst lesen können, steht unter [Wortlaut der Gespräche](memory-and-privacy#wording).
