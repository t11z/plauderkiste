---
title: Gedächtnis und Datenschutz
lead: Was sich die Figuren merken, was dein Server wie lange aufbewahrt und was das Haus verlässt.
knurr: Was auf diesem Schiff gesagt wird, bleibt auf diesem Schiff. Es sei denn, du hast eine Cloud angeheuert.
lotte: Was sagt das Backup zur Löschtaste? Du hast da was übersehen! Hahaha!
---

## Was sich die Figuren merken {#memory}
say: Die letzten drei Besuche, bis zu vierzig Fakten und was noch aussteht. Das Fußballspiel zum Beispiel.
words: erinnern vergessen wissen fakten hund haustier name freund früher behalten merken

Nach jedem Besuch fasst das Sprachmodell ihn zusammen. Die Figuren kennen die letzten drei Besuche, bis zu 40 kurze Fakten („hat ein Kaninchen“) und bis zu acht Dinge, die noch offen sind („am Samstag ist das Spiel“). Was eine weiß, wissen alle, damit ein Kind nicht alles zweimal erzählen muss. Geschwister haben getrennte Gedächtnisse.

Nachnamen, Adressen und Telefonnummern sollen nicht ins Gedächtnis. Telefonnummern filtert das Programm heraus. Für den Rest gibt es eine Anweisung an das Modell und keine Garantie. Eine Sorge bleibt 14 Tage als Merkposten ohne Einzelheiten, damit niemand sie ungeschickt anspricht.

## Das Gedächtnis zurücksetzen {#reset}
say: Ein Knopf, und wir wissen nichts mehr von früheren Besuchen. Sterne und Sachen bleiben.
words: vergessen löschen leeren erinnerung neu anfangen rückgängig

{children.resetMemory} steht neben jedem Kind. Es lässt sich nicht rückgängig machen. Sterne, Sachen aus dem Laden und der Tippfortschritt bleiben. Du kannst das Gedächtnis zurücksetzen und nicht lesen: Was ein Kind den Figuren erzählt hat, bekommst du nicht zu sehen.

## Der Wortlaut der Gespräche {#wording}
say: Dreißig Tage. Einstellen kannst du alles von null bis neunzig.
words: verlauf protokoll mitlesen lesen nachrichten chat aufbewahren speichern wörtlich spionieren sehen geschrieben was mein kind schreibt

Das Zimmer bewahrt auf, was geschrieben wurde, damit dein Kind es nachlesen kann. Nach 30 Tagen wird es gelöscht. Unter {retention.title} kannst du bis zu 90 Tage wählen oder {retention.visit}.

Der Elternbereich zeigt die Gespräche nicht. Erzwungen wird das allerdings nicht: Wer auf einem gekoppelten Gerät das Profil des Kindes öffnet, kann dort den Verlauf lesen.

## Was gespeichert wird und wie lange {#stored}
say: Kommt darauf an: Wortlaut dreißig Tage, Hinweise neunzig, Themen ein Jahr, Sterne, bis du das Profil löschst.
words: daten datenbank dsgvo gdpr aufbewahrung speicherung frist tage monate datenschutz

| Was | Wie lange |
| --- | --- |
| Wortlaut der Gespräche | 30 Tage oder 0 bis 90, je nach Einstellung |
| Hinweise auf Sorgen | 90 Tage |
| Themen der Besuche | 12 Monate |
| Was das Modell gekostet hat | 13 Monate |
| Was Eltern geändert haben | 12 Monate |
| Gedächtnis der Figuren | bis du es zurücksetzt |
| Tippfortschritt, Sterne, Sachen aus dem Laden | bis du das Profil löschst |

Alles liegt in einer Datenbank auf deinem Server. Sie ist nicht verschlüsselt, abgesehen von den Schlüsseln der Anbieter. Die vollständige Liste steht in der [Spezifikation](docs/SPECIFICATION.md#16-data-and-privacy).

## Was das Haus verlässt {#leaving-home}
say: Mit einem Modell aus der Cloud: was dein Kind schreibt. Mit Ollama: nichts.
words: cloud anbieter server internet senden übertragen telemetrie tracking dritte usa weitergabe hochladen offline google openai anthropic

Mit Anthropic, OpenAI oder Google geht jede Nachricht an diesen Anbieter, zusammen mit dem Spitznamen, den letzten Zeilen und dem Gedächtnis. Was dort damit passiert, regeln [dessen Bedingungen](setting-up#language-model). Mit Ollama bleibt es auf deiner Hardware.

Sonst gibt es nur noch die [Benachrichtigung](worries#switches), falls du eine eingerichtet hast. Das Programm sendet keine Nutzungsdaten und sucht nicht nach Updates. Schriften, Bilder und Töne kommen von deinem eigenen Server.

## Das Profil eines Kindes löschen {#deleting}
say: Alles von diesem Kind verschwindet aus der Datenbank. Deine Backups haben es noch.
words: entfernen löschen konto recht auf vergessenwerden backup sicherung endgültig

{app.remove} neben dem Kind löscht alles, was zu ihm gehört. Eine Zeile bleibt zwölf Monate in der Liste dessen, was Eltern geändert haben, mit Spitzname und Datum. Ältere Backups behalten die Daten, bis du sie löschst.
