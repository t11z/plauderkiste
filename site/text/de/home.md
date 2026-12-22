---
title: Plauderkiste: das Handbuch
lead: Plauderkiste ist ein Zimmer voller Computerfiguren, mit denen Kinder zwischen sechs und zehn schreiben, auf deinem eigenen Server. Dieses Handbuch ist für die Erwachsenen.
bolle: Nur herein! Frag uns etwas oder scroll nach unten. Wir kennen das ganze Handbuch.
mimi: Ähm ... diese Seite ist für die Großen. Aber wir mögen Besuch.
---

## Ein Zimmer zum Schreiben {#what-it-is}

Kinder zwischen sechs und zehn schreiben mit einer Handvoll Computerfiguren. Die Figuren antworten, reden miteinander, merken sich Dinge und bieten ab und zu ein kleines Spiel an. Nebenbei lernt ein Kind tippen, und niemand nennt es Übung.

Das Ganze läuft auf einem eigenen Server, für einen Haushalt, in acht Sprachen. Es ist freie Software. Das Sprachmodell bringst du mit, von einem Anbieter oder auf eigener Hardware.

[Einrichten](setting-up) [So läuft ein Besuch ab](a-visit) [Quellcode](https://github.com/t11z/plauderkiste)

## Bevor ein Kind damit spielt {#before}

- Bei einem Cloud-Anbieter verlässt alles, was dein Kind schreibt, dein Netz und wird nach den Bedingungen dieses Anbieters verarbeitet. Googles Bedingungen für die Gemini-API schließen Dienste für Menschen unter 18 aus. Mit einem [lokalen Modell](setting-up#language-model) bleibt alles zu Hause.
- Ein Sprachmodell kann eine Sorge übersehen, eine sehen, wo keine ist, und Falsches erzählen. Die [Hinweise für Eltern](worries#notes) helfen und ersetzen nicht, dass jemand da ist.
- Von den Texten im Zimmer sind nur die deutschen von einem Muttersprachler gegengelesen. Dieses Handbuch ist in keiner Sprache gegengelesen. Bitte [melde](https://github.com/t11z/plauderkiste/issues), was falsch klingt.
- Die Figuren sind mit einem einzigen Modell erprobt, Claude Haiku, auf Deutsch und Englisch und mit einem Kind nach Drehbuch. Ein echtes Kind hat noch nicht gespielt. Was offen ist, steht in der [Spezifikation](docs/SPECIFICATION.md#203-open).
