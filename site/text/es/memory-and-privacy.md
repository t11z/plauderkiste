---
title: Memoria y privacidad
lead: Qué recuerdan los personajes, qué guarda tu servidor y cuánto tiempo, y qué sale de casa.
knurr: Lo que se dice en este barco se queda en este barco. Salvo que hayas contratado una nube.
lotte: ¿Qué le dijo la copia de seguridad al botón de eliminar? ¡Aquí sigo!
---

## Qué recuerdan los personajes {#memory}
say: Las tres últimas visitas, hasta cuarenta datos y lo que está por venir. El partido de fútbol, por ejemplo.
words: recordar olvidar saber datos perro mascota nombre amigo acordarse anterior memoria

Después de cada visita, el modelo de lenguaje la resume. Los personajes conocen las tres últimas visitas, hasta 40 datos breves (“tiene un conejo”) y hasta ocho cosas pendientes (“el partido es el sábado”). Comparten lo que saben, así que no hace falta contar todo dos veces. Entre hermanos, las memorias están separadas.

Los apellidos, las direcciones y los números de teléfono no deben recordarse. Los números de teléfono los filtra el programa. Para lo demás hay una instrucción al modelo y ninguna garantía. Una preocupación se guarda 14 días como una indicación sin detalles, para que nadie saque el tema con torpeza.

## Borrar la memoria {#reset}
say: Un botón, y no sabemos nada de visitas anteriores. Las estrellas y las cosas se quedan.
words: olvidar borrar vaciar eliminar memoria empezar cero deshacer restablecer

{children.resetMemory} está junto a cada perfil. No se puede deshacer. Las estrellas, las cosas de la tienda y el avance con el teclado se quedan. La memoria la puedes borrar, pero no leer: lo que se contó a los personajes no se te muestra.

## El texto de las conversaciones {#wording}
say: Treinta días. Puedes elegir de cero a noventa.
words: historial transcripción registro leer mensajes chat guardar conservar retención espiar ver escrito escribió texto

La sala guarda lo escrito para que se pueda volver a leer. A los 30 días se elimina. En {retention.title} puedes elegir hasta 90 días, o {retention.visit}.

La zona de padres no muestra las conversaciones. Pero nada lo impide del todo: quien abra el perfil en un dispositivo vinculado puede leer allí el historial.

## Qué se guarda y cuánto tiempo {#stored}
say: Depende: el texto treinta días, los avisos noventa, los temas un año, las estrellas mientras exista el perfil.
words: datos base rgpd conservación almacenamiento guardar días meses protección

| Qué | Cuánto tiempo |
| --- | --- |
| El texto de las conversaciones | 30 días, o de 0 a 90, según elijas |
| Los avisos sobre preocupaciones | 90 días |
| Los temas de las visitas | 12 meses |
| Lo que costó el modelo | 13 meses |
| Lo que cambiaron los padres | 12 meses |
| La memoria de los personajes | hasta que la borres |
| El avance con el teclado, las estrellas, las cosas de la tienda | hasta que elimines el perfil |

Todo está en una sola base de datos en tu servidor. No está cifrada, salvo las claves de los proveedores. La lista completa está en la [especificación](docs/SPECIFICATION.md#16-data-and-privacy).

## Qué sale de casa {#leaving-home}
say: Con un modelo en la nube: lo que se escribe en la sala. Con Ollama: nada.
words: nube proveedor servidor internet enviar telemetría rastreo terceros compartir subir sin conexión google openai anthropic

Con Anthropic, OpenAI o Google, cada mensaje va a ese proveedor, junto con el apodo, las últimas líneas y la memoria. Qué pasa allí con ello depende de [las condiciones del proveedor](setting-up#language-model). Con Ollama se queda en tu equipo.

Aparte de eso solo está la [notificación](worries#switches), si configuraste una. El programa no envía datos de uso ni busca actualizaciones. Las fuentes, las imágenes y los sonidos vienen de tu propio servidor.

## Eliminar un perfil {#deleting}
say: Todo lo de ese perfil desaparece de la base de datos. Tus copias de seguridad todavía lo tienen.
words: quitar borrar cuenta olvido copia seguridad definitivamente eliminar derecho perfil

{app.remove}, junto al perfil, elimina todo lo que le pertenece. Una línea queda doce meses en la lista de lo que cambiaron los padres, con el apodo y la fecha. Las copias de seguridad hechas antes conservan los datos hasta que las elimines.
