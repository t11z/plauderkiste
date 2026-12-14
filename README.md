# Plauderkiste

Ein Raum voller Computerfiguren, mit denen Kinder zwischen sechs und zehn Jahren schreiben. Die Figuren antworten, reden miteinander, erinnern sich und bieten kleine Aufgaben an. Nebenbei lernt das Kind, auf der Tastatur zu tippen, ohne dass es je wie eine Übung aussieht.

*A self-hosted chat room where children write with a cast of AI characters and pick up keyboard typing along the way. Documentation is in German for now.*

## Stand

Das Projekt ist in der Spezifikationsphase. Es gibt noch keinen lauffähigen Code.

- [Spezifikation](docs/SPEZIFIKATION.md)
- [Anhang A: Quest-Katalog](docs/anhang/quests.md)
- [Anhang B: Figuren](docs/anhang/figuren.md)
- [Anhang C: Spike zur Orchestrierung](docs/spikes/orchestrierung.md)

## Eckpunkte

- Drei bis sieben Figuren aus 20 mitgelieferten, in Comic-Sprechblasen, mit Reactions und Verlauf
- Verstecktes Tipptraining mit optionalen Quests und Sternen
- Elternbereich mit Tipp-Fortschritt, Gesprächsthemen statt Inhalten, Hinweisen auf sensible Themen und Kostenübersicht
- Anmeldung ausschließlich mit Passkeys
- Acht Sprachen: Deutsch, Englisch, Französisch, Spanisch, Portugiesisch, Russisch, Türkisch, Italienisch
- Selbst betrieben als ein Docker-Container, mit Anthropic, OpenAI, Google oder einem lokalen Modell über Ollama
- Keine Telemetrie, keine externen Abrufe aus dem Browser

## Lizenz

MIT, siehe [LICENSE](LICENSE).
