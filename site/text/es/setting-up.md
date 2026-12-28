---
title: Instalación
lead: Para quien se ocupa del servidor. Hace falta una máquina con Docker, una dirección con HTTPS y, para conversaciones de verdad, un modelo de lenguaje.
pixel: Bip. Tres partes: Docker, una dirección con HTTPS, un modelo de lenguaje.
funki: ¿Todavía sin modelo? La sala funciona igual. Solo que entonces sabemos muy pocas frases.
---

## Probarlo en una máquina {#try-it}
say: Cuatro comandos, y la sala funciona en tu computadora, sin HTTPS y sin modelo.
words: instalar instalación docker compose localhost probar prueba rápido empezar descargar clonar demo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

El registro muestra un código de configuración. Abre `http://localhost:8080` en un navegador en la misma máquina, escribe el código y crea tu llave de acceso. Un segundo dispositivo no puede entrar así: sin HTTPS, los navegadores solo permiten llaves de acceso en `localhost`.

## Una dirección para la casa {#address}
say: La familia abre una dirección con HTTPS. Las llaves de acceso dependen de su nombre: elígelo primero.
words: dominio nombre host dns https tls certificado caddy nginx proxy vpn internet pública url red dirección

Las llaves de acceso pertenecen al nombre de host para el que se crearon. Si cambia, cada adulto necesita una llave de acceso nueva y hay que volver a vincular cada dispositivo. Escribe la dirección en `PUBLIC_URL`, en el archivo `.env`, y elige quién pone el HTTPS:

| HTTPS de | Qué hace falta |
| --- | --- |
| Caddy, que viene incluido | Un nombre público que apunte a la máquina, y los puertos 80 y 443 abiertos. Arranca con `docker compose --profile caddy up -d`. |
| Tu propio proxy inverso | Apúntalo a `127.0.0.1:8080`. No debe acumular la respuesta de la sala, o los globos llegan a tirones. |
| Una red doméstica sin nombre público | Un certificado mediante un desafío DNS, o la autoridad de certificación propia de Caddy, cuyo certificado raíz se instala en cada dispositivo. |

El lugar recomendado es la red doméstica o una VPN. Los pasos de cada camino están en el [manual de operación](docs/OPERATIONS.md#2-installation).

## Primeros pasos en la zona de padres {#first-steps}
say: Modelo de lenguaje, línea de ayuda, perfil, dispositivo. Tras el cuarto paso ya se puede empezar.
words: empezar perfil configurar ajustes crear apodo imagen dirección género comenzar

1. {model.title}: elige un proveedor, escribe la clave, elige un modelo. Al guardar se hace una llamada de prueba y se indica cuánto tardó.
2. {helpline.title}: elige tu país. Sin eso, la tarjeta para preocupaciones serias no lleva ningún número.
3. {children.add}: apodo, imagen, idioma y nivel de lectura. Los personajes usan el apodo, así que basta con un nombre de pila. Puede haber doce perfiles.
4. {devices.pairThis}: en el dispositivo que se usará en la sala. Para otro, elige {devices.pairOther} y escanea allí el código.

![El formulario de un perfil: apodo, cómo hablan los personajes de esa persona, imagen, idioma en la sala y nivel de lectura.](child-form)

El nivel de lectura fija qué tan largo es un globo de diálogo y con qué rapidez aparece el texto. Qué significa cada nivel está en [leer al mismo tiempo](a-visit#reading-along).

## Los ocho idiomas {#languages}
say: La zona de padres sigue a tu navegador. En la sala escribimos en el idioma que diga el perfil.
words: alemán inglés francés español portugués ruso turco italiano traducción hablar bilingüe lengua idioma

Alemán, inglés, francés, español, portugués, ruso, turco e italiano. La zona de padres toma el idioma del navegador, y puedes cambiarlo al pie de la página. La sala habla el idioma del perfil, así que dos hermanos pueden tener dos idiomas.

Los trabalenguas, los hechizos y las rimas están escritos para cada idioma y no traducidos. Solo los textos alemanes fueron revisados por una persona nativa. Los demás idiomas están marcados en la lista.

## Elegir un modelo de lenguaje {#language-model}
say: Uno pequeño y rápido. La lista marca cuáles. Con Ollama puede funcionar en tu casa.
words: ia proveedor anthropic claude openai chatgpt gpt google gemini ollama local sin conexión clave api condiciones edad menores 13 18

La lista de modelos viene del proveedor, y los pequeños y rápidos están marcados como recomendados. La sala se hizo para ellos, y son los que menos cuestan.

| Proveedor | Qué dicen sus condiciones sobre menores |
| --- | --- |
| Anthropic | Los servicios para menores están permitidos con medidas de protección. Hay que decirles a los usuarios que hablan con una IA. |
| OpenAI | Los servicios para menores están permitidos con medidas de protección. Para menores de 13 años se exige que no se conserve ningún dato, y eso lo tienes que acordar con OpenAI. |
| Google | Las condiciones de la API de Gemini excluyen los servicios para menores de 18 años. |
| Ollama | Funciona en tu propio equipo. Nada sale de casa. |

*A diciembre de 2026, sin valor de asesoría legal.*

Hasta ahora, los personajes solo se probaron con Claude Haiku. Un modelo local tiene que terminar una escena en 30 segundos y respetar el formato. Si no lo logra, los personajes solo dicen frases preparadas.

Mientras no elijas un modelo, la sala funciona en modo de demostración: los personajes responden con frases preparadas, y nada sale de tu servidor.

## Cómo entran los padres {#sign-in}
say: Con una llave de acceso, cada vez que entras en la zona de padres. No hay contraseña.
words: iniciar sesión entrar cuenta contraseña huella cara perdida olvidada segundo pareja madre padre llave

La primera cuenta necesita el código de configuración del registro, para que la instancia no sea de quien la encuentre primero. La zona de padres pide la llave de acceso en cada entrada y se cierra al salir o tras diez minutos sin actividad.

{parents.invite} crea un enlace para la segunda persona adulta. Funciona una vez y durante 15 minutos. Un segundo dispositivo tuyo se añade igual, y con cualquiera de los dos vuelves a entrar si se pierde una llave de acceso.

Si se pierden todas las llaves de acceso, quien se ocupa del servidor obtiene un código de configuración nuevo con `docker compose exec plauderkiste plauderkiste setup-code`. Los perfiles y los ajustes quedan como están.

## Cómo se entra en la sala {#devices}
say: Los niños no inician sesión. Vinculas el dispositivo una vez, y después basta con tocar la imagen.
words: entrar tableta portátil laptop teléfono computadora vincular código robado desvincular perfil hermanos teclado app navegador ipad android dispositivo

![La página de inicio en un dispositivo vinculado: la pregunta “¿Quién charla hoy?” sobre las imágenes de dos niños, Kim y Robin.](profiles)

Un dispositivo vinculado abre la vista de los niños y nada más. Tú eliges qué perfiles muestra. Un dispositivo perdido se desvincula en {devices.title} y queda bloqueado al instante.

Usa una computadora con un teclado de verdad. La sala también funciona en una tableta, pero lo que se escribe sobre el cristal no se mide.

## Copias de seguridad, actualizaciones y problemas {#running}
say: El manual de operación tiene los comandos para copias y actualizaciones, y una tabla para los problemas.
words: actualizar actualización copia seguridad restaurar versión error problema roto fallo registro bloqueado

Vale la pena conocer dos comandos. El primero hace una copia de seguridad con el servidor en marcha; el segundo trae una versión nueva:

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

Una copia de seguridad conserva lo que la instancia elimina después, conversaciones incluidas. Cómo restaurar una, cómo volver a una versión anterior y qué hacer cuando algo no funciona está en el [manual de operación](docs/OPERATIONS.md).
