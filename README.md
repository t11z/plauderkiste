# Plauderkiste

A room full of computer characters that children between six and ten write with. The characters answer, talk to each other, remember things and offer small tasks. Along the way the child learns to type on a keyboard, without it ever looking like an exercise.

"Plauderkiste" is German for "chatterbox".

## Status

The project is in its specification phase. There is no runnable code yet.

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

## Licence

MIT, see [LICENSE](LICENSE).
