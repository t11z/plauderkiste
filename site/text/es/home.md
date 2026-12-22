---
title: Plauderkiste: la guía
lead: Plauderkiste es una sala con personajes de computadora con los que escriben niños de entre seis y diez años, en tu propio servidor. Esta guía es para las personas adultas.
bolle: ¡Adelante! Pregúntanos algo o baja por la página. Nos sabemos toda la guía.
mimi: Ehm... esta página es para los mayores. Pero nos gustan las visitas.
---

## Una sala para escribir {#what-it-is}

Niños de entre seis y diez años escriben con un puñado de personajes de computadora. Los personajes responden, hablan entre ellos, recuerdan cosas y de vez en cuando proponen un minijuego. De paso se aprende a escribir con el teclado, y nadie lo llama ejercicio.

Todo funciona en un servidor propio, para un hogar, en ocho idiomas. Es software libre. El modelo de lenguaje lo pones tú, de un proveedor o en tu propio equipo. “Plauderkiste” es una palabra alemana para quien habla por los codos.

[Instalar](setting-up) [Ver cómo es una visita](a-visit) [Código fuente](https://github.com/t11z/plauderkiste)

## Antes de que lo use un niño {#before}

- Con un proveedor en la nube, lo que tu hijo o tu hija escribe sale de tu red y se procesa según las condiciones de ese proveedor. Las condiciones de Google para la API de Gemini excluyen los servicios para menores de 18 años. Con un [modelo local](setting-up#language-model), todo se queda en casa.
- Un modelo de lenguaje puede pasar por alto una preocupación, ver una donde no la hay y decir cosas falsas. Los [avisos para padres](worries#notes) ayudan y no sustituyen la presencia.
- De los textos de la sala, solo los alemanes fueron revisados por una persona nativa. Esta guía no fue revisada en ningún idioma. Por favor, [avisa](https://github.com/t11z/plauderkiste/issues) de lo que suene mal.
- Los personajes se probaron con un solo modelo, Claude Haiku, en alemán e inglés, y con un niño simulado por un guion. Ningún niño real ha jugado todavía. Lo que queda pendiente está en la [especificación](docs/SPECIFICATION.md#203-open).
